import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db";
import { sendInvitationEmail } from "@/lib/email";
import { admin, createTenant, createUser } from "../../../test/database";
import {
  acceptInvitation,
  createInvitation,
  findInvitation,
  listOpenInvitations,
  listPeople,
  removeMembership,
  resolveAccess,
  revokeInvitation,
  selectMembership,
  type Actor,
} from "./service";

vi.mock("@/lib/email", () => ({ sendInvitationEmail: vi.fn() }));

process.env.BETTER_AUTH_SECRET ??= "segredo-usado-somente-nos-testes-0000";
process.env.SMTP_URL ??= "smtp://localhost:1025";
process.env.MAIL_FROM ??= "nao-responda@exemplo.test";

const PASSWORD = "senha-de-teste-123";

async function createActor(role: Actor["role"] = "NETWORK_ADMIN"): Promise<Actor> {
  const tenant = await createTenant();
  const { user, membership } = await createUser(tenant.id, role);
  return {
    schoolIds: role === "NETWORK_ADMIN" ? "all" : [],
    userId: user.id,
    membershipId: membership.id,
    tenantId: tenant.id,
    tenantName: tenant.name,
    role,
  };
}

const newEmail = () => `${randomUUID()}@exemplo.test`;

/* O token só existe no link enviado por e-mail. */
function lastToken() {
  const url = vi.mocked(sendInvitationEmail).mock.lastCall?.[0].url ?? "";
  return url.split("/convite/")[1] ?? "";
}

let actorA: Actor;
let actorB: Actor;

beforeAll(async () => {
  actorA = await createActor();
  actorB = await createActor();
});

beforeEach(() => {
  vi.mocked(sendInvitationEmail).mockReset();
});

afterAll(async () => {
  await admin.$disconnect();
  await getDb().$disconnect();
});

describe("convite", () => {
  it("cria conta e vínculo, registra auditoria e só vale uma vez", async () => {
    const email = newEmail();
    const school = await admin.school.create({
      data: { tenantId: actorA.tenantId, name: randomUUID() },
    });
    await createInvitation(actorA, {
      email: email.toUpperCase(),
      role: "SECRETARY",
      schoolIds: [school.id],
    });
    const token = lastToken();

    const result = await acceptInvitation(token, { name: "Nova Pessoa", password: PASSWORD }, null);

    expect(result).toEqual({ email, createdAccount: true });
    const user = await admin.user.findUniqueOrThrow({
      where: { email },
      include: { memberships: true, accounts: true },
    });
    expect(user.memberships).toMatchObject([{ tenantId: actorA.tenantId, role: "SECRETARY" }]);
    expect(user.accounts[0]?.password).not.toBe(PASSWORD);

    const logs = await admin.auditLog.findMany({ where: { tenantId: actorA.tenantId } });
    expect(logs.map((log) => log.action)).toEqual(
      expect.arrayContaining(["invitation.created", "invitation.accepted", "membership.created"]),
    );
    expect(JSON.stringify(logs)).not.toContain(email);

    await expect(
      acceptInvitation(token, { name: "Outra Pessoa", password: PASSWORD }, null),
    ).rejects.toMatchObject({ code: "invitation_invalid" });
  });

  it("não grava o token no banco", async () => {
    const { id } = await createInvitation(actorA, { email: newEmail(), role: "TEACHER" });
    const stored = await admin.invitation.findUniqueOrThrow({ where: { id } });

    expect(stored.tokenHash).not.toContain(lastToken());
  });

  it("recusa convite vencido, cancelado ou substituído", async () => {
    const expired = await createInvitation(actorA, { email: newEmail(), role: "TEACHER" });
    const expiredToken = lastToken();
    await admin.invitation.update({
      where: { id: expired.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect(await findInvitation(expiredToken)).toBeNull();

    const revoked = await createInvitation(actorA, { email: newEmail(), role: "TEACHER" });
    const revokedToken = lastToken();
    await revokeInvitation(actorA, { id: revoked.id });
    expect(await findInvitation(revokedToken)).toBeNull();

    const email = newEmail();
    await createInvitation(actorA, { email, role: "TEACHER" });
    const oldToken = lastToken();
    await createInvitation(actorA, { email, role: "TEACHER" });
    expect(await findInvitation(oldToken)).toBeNull();
    expect(await findInvitation(lastToken())).not.toBeNull();
  });

  it("exige que quem já tem conta entre com ela", async () => {
    const existing = await createUser(actorB.tenantId, "TEACHER");
    await createInvitation(actorA, { email: existing.user.email, role: "TEACHER" });
    const token = lastToken();

    await expect(acceptInvitation(token, {}, null)).rejects.toMatchObject({
      code: "login_required",
    });
    await expect(acceptInvitation(token, {}, actorA.userId)).rejects.toMatchObject({
      code: "login_required",
    });

    const result = await acceptInvitation(token, {}, existing.user.id);

    expect(result.createdAccount).toBe(false);
    expect((await resolveAccess(existing.user.id, null)).memberships).toHaveLength(2);
  });

  it("não convida quem já tem o perfil na rede", async () => {
    const member = await createUser(actorA.tenantId, "TEACHER");

    await expect(
      createInvitation(actorA, { email: member.user.email, role: "TEACHER" }),
    ).rejects.toMatchObject({ code: "already_member" });
  });

  it("exige escola para direção e secretaria e não aceita escola de outra rede", async () => {
    const other = await admin.school.create({
      data: { tenantId: actorB.tenantId, name: randomUUID() },
    });

    await expect(
      createInvitation(actorA, { email: newEmail(), role: "SECRETARY" }),
    ).rejects.toThrow();
    await expect(
      createInvitation(actorA, { email: newEmail(), role: "SECRETARY", schoolIds: [other.id] }),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("vincula as escolas do convite a quem aceita", async () => {
    const school = await admin.school.create({
      data: { tenantId: actorA.tenantId, name: randomUUID() },
    });
    const email = newEmail();
    await createInvitation(actorA, { email, role: "SCHOOL_MANAGEMENT", schoolIds: [school.id] });
    await acceptInvitation(lastToken(), { name: "Direção", password: PASSWORD }, null);
    const user = await admin.user.findUniqueOrThrow({ where: { email } });

    expect((await resolveAccess(user.id, null)).actor?.schoolIds).toEqual([school.id]);
  });

  it("valida a entrada no servidor", async () => {
    await expect(createInvitation(actorA, { email: "x", role: "ROOT" })).rejects.toThrow();
    await createInvitation(actorA, { email: newEmail(), role: "TEACHER" });
    await expect(
      acceptInvitation(lastToken(), { name: "Ana", password: "curta" }, null),
    ).rejects.toThrow();
  });
});

describe("permissão e isolamento", () => {
  it.each(["SCHOOL_MANAGEMENT", "SECRETARY", "TEACHER", "FAMILY"] as const)(
    "%s não gerencia convites",
    async (role) => {
      const actor = await createActor(role);
      const forbidden = { code: "forbidden" };

      await expect(
        createInvitation(actor, { email: newEmail(), role: "TEACHER" }),
      ).rejects.toMatchObject(forbidden);
      await expect(listOpenInvitations(actor)).rejects.toMatchObject(forbidden);
      await expect(revokeInvitation(actor, { id: randomUUID() })).rejects.toMatchObject(forbidden);
    },
  );

  it("a rede B não vê nem cancela convites da rede A", async () => {
    const { id } = await createInvitation(actorA, { email: newEmail(), role: "TEACHER" });

    const visible = await listOpenInvitations(actorB);
    expect(visible.map((item) => item.id)).not.toContain(id);
    await expect(revokeInvitation(actorB, { id })).rejects.toMatchObject({ code: "not_found" });
  });

  it("não permite ativar o vínculo de outra pessoa", async () => {
    await expect(
      selectMembership(actorA.userId, randomUUID(), { membershipId: actorB.membershipId }),
    ).rejects.toMatchObject({ code: "forbidden" });

    const access = await resolveAccess(actorA.userId, actorB.membershipId);
    expect(access.actor?.tenantId).toBe(actorA.tenantId);
  });
});

describe("retirar vínculo", () => {
  it("só dentro da própria rede, e nunca o próprio acesso", async () => {
    const actor = await createActor();
    const { membership } = await createUser(actor.tenantId, "TEACHER");

    await expect(removeMembership(actorB, { membershipId: membership.id })).rejects.toThrow(
      "não encontrado",
    );
    await expect(removeMembership(actor, { membershipId: actor.membershipId })).rejects.toThrow(
      "próprio acesso",
    );

    await removeMembership(actor, { membershipId: membership.id });
    const people = await listPeople(actor);
    expect(people.map((person) => person.membershipId)).toEqual([actor.membershipId]);
  });
});
