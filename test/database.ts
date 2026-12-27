import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Role } from "@/generated/prisma/client";

/* Conexão do dono das tabelas, só para preparar e conferir dados nos testes. */
export const admin = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.TEST_MIGRATION_DATABASE_URL }),
});

export async function createTenant() {
  return admin.tenant.create({ data: { name: `Rede de teste ${randomUUID()}` } });
}

export async function createUser(tenantId: string, role: Role) {
  const id = randomUUID();
  const user = await admin.user.create({
    data: { id, name: "Pessoa de Teste", email: `${id}@exemplo.test` },
  });
  const membership = await admin.membership.create({ data: { tenantId, userId: id, role } });
  return { user, membership };
}
