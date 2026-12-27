/*
 * Usuários de demonstração, um por perfil. Só para desenvolvimento local.
 * A escola de demonstração completa faz parte da Fase 1.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient, type Role } from "../src/generated/prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

const USERS: { email: string; name: string; role: Role }[] = [
  { email: "admin@demo.test", name: "Admin Demo", role: "NETWORK_ADMIN" },
  { email: "direcao@demo.test", name: "Direção Demo", role: "SCHOOL_MANAGEMENT" },
  { email: "secretaria@demo.test", name: "Secretaria Demo", role: "SECRETARY" },
  { email: "professor@demo.test", name: "Professor Demo", role: "TEACHER" },
  { email: "familia@demo.test", name: "Família Demo", role: "FAMILY" },
];

async function main() {
  const url = new URL(process.env.MIGRATION_DATABASE_URL ?? "");
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("O seed de demonstração só roda em banco local.");
  }
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("Defina SEED_PASSWORD com pelo menos 12 caracteres no .env.");
  }

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.toString() }) });
  const tenant =
    (await db.tenant.findFirst({ where: { name: "Rede Demonstração" } })) ??
    (await db.tenant.create({ data: { name: "Rede Demonstração" } }));
  const passwordHash = await hashPassword(password);

  for (const { email, name, role } of USERS) {
    const user = await db.user.upsert({
      where: { email },
      create: { id: randomUUID(), email, name, emailVerified: true },
      update: {},
    });
    const account = await db.account.findFirst({ where: { userId: user.id } });
    if (!account) {
      await db.account.create({
        data: {
          id: randomUUID(),
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });
    }
    await db.membership.upsert({
      where: { userId_tenantId_role: { userId: user.id, tenantId: tenant.id, role } },
      create: { userId: user.id, tenantId: tenant.id, role },
      update: {},
    });
  }
  await db.$disconnect();
  console.log("Dados de demonstração prontos.");
}

void main();
