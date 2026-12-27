import type { Role } from "@/generated/prisma/enums";
import { DomainError } from "@/lib/errors";
import { can, type Permission } from "@/modules/identity/permissions";

export type Actor = {
  userId: string;
  membershipId: string;
  tenantId: string;
  tenantName: string;
  role: Role;
  /* Escolas a que a pessoa tem acesso. "all" é o admin da rede. */
  schoolIds: readonly string[] | "all";
};

/* Perfis que só atuam nas escolas vinculadas. */
export const SCHOOL_SCOPED_ROLES: readonly Role[] = ["SCHOOL_MANAGEMENT", "SECRETARY"];

function forbidden() {
  return new DomainError("forbidden", "Seu perfil não permite esta ação.");
}

export function authorize(actor: Actor, permission: Permission): void {
  if (!can(actor.role, permission)) throw forbidden();
}

export function authorizeSchool(actor: Actor, permission: Permission, schoolId: string): void {
  authorize(actor, permission);
  if (actor.schoolIds !== "all" && !actor.schoolIds.includes(schoolId)) throw forbidden();
}

/* Filtro de schoolId para consultas. `undefined` não restringe (admin da rede). */
export function schoolScope(actor: Actor): { in: string[] } | undefined {
  return actor.schoolIds === "all" ? undefined : { in: [...actor.schoolIds] };
}
