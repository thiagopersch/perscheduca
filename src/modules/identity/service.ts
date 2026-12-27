import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { Role } from "@/generated/prisma/enums";
import { recordAction, recordAudit } from "@/lib/audit";
import { authorize, SCHOOL_SCOPED_ROLES, type Actor } from "@/lib/authorization";
import { sendInvitationEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { DomainError } from "@/lib/errors";
import { describeError, logger } from "@/lib/logger";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import { ROLE_LABELS } from "./permissions";
import * as repository from "./repository";
import {
  invitationIdSchema,
  inviteSchema,
  membershipIdSchema,
  membershipSchoolSchema,
  newAccountSchema,
} from "./schemas";

const INVITATION_DAYS = 7;

export { authorize, type Actor };

/* A rede ativa vem do vínculo guardado na sessão, nunca do navegador. */
export async function resolveAccess(userId: string, activeMembershipId: string | null | undefined) {
  const memberships = await repository.listMemberships(userId);
  const chosen =
    memberships.find((item) => item.id === activeMembershipId) ??
    (memberships.length === 1 ? memberships[0] : undefined);
  const actor: Actor | null = chosen
    ? {
        schoolIds: await schoolsOf(chosen),
        userId,
        membershipId: chosen.id,
        tenantId: chosen.tenantId,
        tenantName: chosen.tenantName,
        role: chosen.role,
      }
    : null;
  return { memberships, actor };
}

async function schoolsOf(membership: {
  id: string;
  tenantId: string;
  role: Role;
}): Promise<Actor["schoolIds"]> {
  if (membership.role === "NETWORK_ADMIN") return "all";
  const links = await withTenant(membership.tenantId, (tx) =>
    tx.membershipSchool.findMany({ where: { membershipId: membership.id } }),
  );
  return links.map((link) => link.schoolId);
}

export async function selectMembership(userId: string, sessionId: string, input: unknown) {
  const { membershipId } = membershipIdSchema.parse(input);
  const memberships = await repository.listMemberships(userId);
  if (!memberships.some((item) => item.id === membershipId)) {
    throw new DomainError("forbidden", "Você não tem acesso a esta rede.");
  }
  await repository.setActiveMembership(userId, sessionId, membershipId);
}

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

async function issueInvitation(
  tx: TenantTransaction,
  data: {
    tenantId: string;
    email: string;
    role: Role;
    schoolIds: string[];
    invitedById: string | null;
  },
) {
  const { tenantId, email, role, invitedById } = data;
  const schoolIds = SCHOOL_SCOPED_ROLES.includes(role) ? [...new Set(data.schoolIds)] : [];
  if ((await tx.school.count({ where: { id: { in: schoolIds } } })) !== schoolIds.length) {
    throw new DomainError("not_found", "Escola não encontrada. Atualize a página.");
  }
  const member = await tx.membership.findFirst({
    where: { tenantId, role, user: { email } },
    include: { schools: true },
  });
  /* Quem já tem o perfil ainda pode ser convidado para outra escola. */
  const linked = new Set(member?.schools.map((link) => link.schoolId));
  if (member && schoolIds.every((id) => linked.has(id))) {
    throw new DomainError("already_member", "Esta pessoa já tem este perfil na rede.");
  }
  /* Um convite novo invalida os anteriores para o mesmo e-mail e perfil. */
  await tx.invitation.updateMany({
    where: { email, role, acceptedAt: null, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  const token = randomBytes(32).toString("base64url");
  const invitation = await tx.invitation.create({
    data: {
      tenantId,
      email,
      role,
      invitedById,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + INVITATION_DAYS * 24 * 60 * 60 * 1000),
    },
  });
  await tx.invitationSchool.createMany({
    data: schoolIds.map((schoolId) => ({ tenantId, invitationId: invitation.id, schoolId })),
  });
  await recordAudit(tx, {
    tenantId,
    actorUserId: invitedById,
    action: "invitation.created",
    entity: "Invitation",
    entityId: invitation.id,
    metadata: { role },
  });
  const tenant = await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } });
  return { invitation, token, tenantName: tenant.name };
}

async function deliver(issued: Awaited<ReturnType<typeof issueInvitation>>) {
  const { invitation, token, tenantName } = issued;
  try {
    await sendInvitationEmail({
      tenantId: invitation.tenantId,
      to: invitation.email,
      tenantName,
      roleLabel: ROLE_LABELS[invitation.role],
      url: new URL(`/convite/${token}`, env().BETTER_AUTH_URL).toString(),
      days: INVITATION_DAYS,
    });
    return true;
  } catch (error) {
    logger.error("invitation.email_failed", {
      entityId: invitation.id,
      ...describeError(error),
    });
    return false;
  }
}

export async function createInvitation(actor: Actor, input: unknown) {
  authorize(actor, "invitations.manage");
  const data = inviteSchema.parse(input);
  const issued = await withTenant(actor.tenantId, (tx) =>
    issueInvitation(tx, { ...data, tenantId: actor.tenantId, invitedById: actor.userId }),
  );
  return { id: issued.invitation.id, emailSent: await deliver(issued) };
}

/* Usado apenas pela tarefa administrativa que cria uma rede. */
export async function inviteFirstAdmin(tenantId: string, rawEmail: string) {
  const data = inviteSchema.parse({ email: rawEmail, role: "NETWORK_ADMIN" });
  const issued = await withTenant(tenantId, (tx) =>
    issueInvitation(tx, { ...data, tenantId, invitedById: null }),
  );
  return { token: issued.token, emailSent: await deliver(issued) };
}

export async function listOpenInvitations(actor: Actor) {
  authorize(actor, "invitations.manage");
  const invitations = await withTenant(actor.tenantId, (tx) =>
    tx.invitation.findMany({
      where: { acceptedAt: null, revokedAt: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        schools: { select: { school: { select: { name: true } } } },
      },
    }),
  );
  return invitations.map(({ schools, ...item }) => ({
    ...item,
    schoolNames: schools.map((link) => link.school.name),
    expired: item.expiresAt <= new Date(),
  }));
}

export async function revokeInvitation(actor: Actor, input: unknown) {
  authorize(actor, "invitations.manage");
  const { id } = invitationIdSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const { count } = await tx.invitation.updateMany({
      where: { id, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (count !== 1) {
      throw new DomainError("not_found", "Convite não encontrado. Atualize a página.");
    }
    await recordAudit(tx, {
      tenantId: actor.tenantId,
      actorUserId: actor.userId,
      action: "invitation.revoked",
      entity: "Invitation",
      entityId: id,
    });
  });
}

function invalidInvitation() {
  return new DomainError(
    "invitation_invalid",
    "Este convite não é mais válido. Peça um novo à sua escola.",
  );
}

export async function findInvitation(token: string) {
  const tokenHash = hashToken(token);
  const tenantId = await repository.findInvitationTenant(tokenHash);
  if (!tenantId) return null;
  const found = await withTenant(tenantId, async (tx) => ({
    invitation: await tx.invitation.findUnique({ where: { tokenHash } }),
    tenant: await tx.tenant.findUniqueOrThrow({ where: { id: tenantId } }),
  }));
  const { invitation, tenant } = found;
  if (!invitation || invitation.acceptedAt || invitation.revokedAt) return null;
  if (invitation.expiresAt <= new Date()) return null;
  const user = await repository.findUserByEmail(invitation.email);
  return {
    id: invitation.id,
    tenantId,
    tenantName: tenant.name,
    email: invitation.email,
    role: invitation.role,
    existingUserId: user?.id ?? null,
  };
}

export async function acceptInvitation(
  token: string,
  input: unknown,
  currentUserId: string | null,
) {
  const pending = await findInvitation(token);
  if (!pending) throw invalidInvitation();

  const { existingUserId, tenantId, role, email } = pending;
  if (existingUserId && existingUserId !== currentUserId) {
    throw new DomainError("login_required", "Entre com a sua conta para aceitar o convite.");
  }

  let account: { name: string; passwordHash: string } | null = null;
  if (!existingUserId) {
    const data = newAccountSchema.parse(input);
    account = { name: data.name, passwordHash: await hashPassword(data.password) };
  }
  const userId = existingUserId ?? randomUUID();

  await withTenant(tenantId, async (tx) => {
    /* A condição no próprio UPDATE impede que o convite seja usado duas vezes. */
    const { count } = await tx.invitation.updateMany({
      where: { id: pending.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { acceptedAt: new Date() },
    });
    if (count !== 1) throw invalidInvitation();

    if (account) {
      /* O e-mail é considerado confirmado: o link só chega por ele. */
      await tx.user.create({
        data: { id: userId, name: account.name, email, emailVerified: true },
      });
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: account.passwordHash,
        },
      });
    }
    const membership = await tx.membership.upsert({
      where: { userId_tenantId_role: { userId, tenantId, role } },
      create: { userId, tenantId, role },
      update: {},
    });
    const schools = await tx.invitationSchool.findMany({ where: { invitationId: pending.id } });
    await tx.membershipSchool.createMany({
      data: schools.map(({ schoolId }) => ({ tenantId, membershipId: membership.id, schoolId })),
      skipDuplicates: true,
    });
    await recordAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: "invitation.accepted",
      entity: "Invitation",
      entityId: pending.id,
    });
    await recordAudit(tx, {
      tenantId,
      actorUserId: userId,
      action: "membership.created",
      entity: "Membership",
      entityId: membership.id,
      metadata: { role },
    });
  });

  return { email, createdAccount: account !== null };
}

/* O professor é reconhecido pelo e-mail do cadastro, comprovado pelo convite. */
export async function getUserEmail(userId: string): Promise<string | null> {
  return repository.findUserEmail(userId);
}

/* Para avisar quem tem acesso entre os e-mails do cadastro. */
export async function findUserIdsByEmails(emails: string[]): Promise<string[]> {
  return repository.findUserIds(emails);
}

/* Pessoas com acesso à rede. O vínculo não tem RLS: o filtro por rede é explícito. */
export async function listPeople(actor: Actor) {
  authorize(actor, "invitations.manage");
  const memberships = await withTenant(actor.tenantId, (tx) =>
    tx.membership.findMany({
      where: { tenantId: actor.tenantId },
      include: {
        user: { select: { name: true, email: true } },
        schools: { include: { school: { select: { id: true, name: true } } } },
      },
      orderBy: [{ user: { name: "asc" } }, { role: "asc" }],
    }),
  );
  return memberships.map((item) => ({
    membershipId: item.id,
    name: item.user.name,
    email: item.user.email,
    role: item.role,
    own: item.userId === actor.userId,
    schools: item.schools.map((link) => link.school),
  }));
}

/* Tira o acesso. A conta e o que a pessoa registrou continuam. */
export async function removeMembership(actor: Actor, input: unknown) {
  authorize(actor, "invitations.manage");
  const { membershipId } = membershipIdSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    /* Trava os administradores: dois não podem se remover ao mesmo tempo. */
    await tx.$queryRaw`
      select id from memberships
      where tenant_id = ${actor.tenantId}::uuid and role = 'NETWORK_ADMIN'
      for update
    `;
    const membership = await tx.membership.findFirst({
      where: { id: membershipId, tenantId: actor.tenantId },
      include: { user: true },
    });
    if (!membership) throw new DomainError("not_found", "Vínculo não encontrado.");
    if (membership.userId === actor.userId) {
      throw new DomainError("own_access", "Você não pode retirar o próprio acesso.");
    }
    const { userId, role } = membership;
    await tx.membership.delete({ where: { id: membershipId } });
    await tx.invitation.updateMany({
      where: { email: membership.user.email, role, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    /* Sem nenhum vínculo na rede, os aparelhos deixam de receber avisos. */
    if (!(await tx.membership.count({ where: { userId, tenantId: actor.tenantId } }))) {
      await tx.pushSubscription.deleteMany({ where: { userId } });
    }
    await recordAction(tx, actor, "membership.removed", "Membership", membershipId, { role });
  });
}

export async function removeMembershipSchool(actor: Actor, input: unknown) {
  authorize(actor, "invitations.manage");
  const { membershipId, schoolId } = membershipSchoolSchema.parse(input);
  await withTenant(actor.tenantId, async (tx) => {
    const { count } = await tx.membershipSchool.deleteMany({ where: { membershipId, schoolId } });
    if (!count) throw new DomainError("not_found", "Vínculo não encontrado.");
    await recordAction(tx, actor, "membership.school_removed", "Membership", membershipId, {
      schoolId,
    });
  });
}

/* Redes da pessoa, da mais antiga para a mais nova. */
export async function listMembershipTenantIds(userId: string) {
  return (await repository.listMemberships(userId)).map(({ tenantId }) => tenantId);
}
