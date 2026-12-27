/*
 * Único lugar que consulta usuários, sessões e vínculos, que são lidos antes de
 * existir uma rede e por isso ficam fora do RLS.
 */
import { getDb } from "@/lib/db";
import { withTenant } from "@/lib/tenant";

export async function listMemberships(userId: string) {
  const memberships = await getDb().membership.findMany({
    where: { userId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return Promise.all(
    memberships.map(async (membership) => {
      const tenant = await withTenant(membership.tenantId, (tx) =>
        tx.tenant.findUniqueOrThrow({ where: { id: membership.tenantId } }),
      );
      return { ...membership, tenantName: tenant.name };
    }),
  );
}

export async function setActiveMembership(userId: string, sessionId: string, membershipId: string) {
  await getDb().session.updateMany({
    where: { id: sessionId, userId },
    data: { activeMembershipId: membershipId },
  });
}

export function findUserByEmail(email: string) {
  return getDb().user.findUnique({ where: { email }, select: { id: true } });
}

export async function findInvitationTenant(tokenHash: string): Promise<string | null> {
  const rows = await getDb().$queryRaw<{ tenant_id: string | null }[]>`
    select find_invitation_tenant(${tokenHash}) as tenant_id
  `;
  return rows[0]?.tenant_id ?? null;
}

export async function findUserIds(emails: string[]) {
  const users = await getDb().user.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

export async function findUserEmail(userId: string) {
  const user = await getDb().user.findUnique({ where: { id: userId }, select: { email: true } });
  return user?.email ?? null;
}
