import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { getAuth } from "@/lib/auth";
import { ROLE_HOME } from "@/modules/identity/permissions";
import { resolveAccess } from "@/modules/identity/service";

export const getSession = cache(async () => getAuth().api.getSession({ headers: await headers() }));

export const getAccess = cache(async () => {
  const current = await getSession();
  if (!current) return null;
  const access = await resolveAccess(current.user.id, current.session.activeMembershipId);
  return { ...access, user: current.user, sessionId: current.session.id };
});

export async function requireAccess() {
  const access = await getAccess();
  if (!access) redirect("/login");
  return access;
}

/* Chame em cada página e Server Action: o layout não roda de novo a cada navegação. */
export async function requireActor(roles?: readonly Role[]) {
  const access = await requireAccess();
  const { actor } = access;
  if (!actor) redirect("/selecionar-rede");
  if (roles && !roles.includes(actor.role)) redirect(ROLE_HOME[actor.role]);
  return { ...actor, userName: access.user.name };
}
