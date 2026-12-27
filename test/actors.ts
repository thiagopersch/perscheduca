import { randomUUID } from "node:crypto";
import type { Role } from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import { admin, createUser } from "./database";

export async function createActor(
  tenantId: string,
  role: Role,
  schoolIds: string[] = [],
): Promise<Actor> {
  const { user, membership } = await createUser(tenantId, role);
  return {
    userId: user.id,
    membershipId: membership.id,
    tenantId,
    tenantName: "Rede de teste",
    role,
    schoolIds: role === "NETWORK_ADMIN" ? "all" : schoolIds,
  };
}

export function createSchoolRecord(tenantId: string) {
  return admin.school.create({ data: { tenantId, name: `Escola ${randomUUID()}` } });
}
