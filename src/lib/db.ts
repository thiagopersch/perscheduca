import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { SerializedPrismaPg } from "@/lib/serialized-adapter";
import { PrismaClient } from "@/generated/prisma/client";

/*
 * Cliente sem rede definida. Fora de src/lib e src/modules/identity, use withTenant().
 * O teste src/lib/architecture.test.ts falha se for importado em outro lugar.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL não definida");
  const pool = new Pool({ connectionString });
  /* Na Vercel (Fluid compute), fecha conexões ociosas antes de a instância ser suspensa. */
  attachDatabasePool(pool);
  /* "minimal": as mensagens de erro não repetem os valores da consulta. */
  return new PrismaClient({
    adapter: new SerializedPrismaPg(pool, { disposeExternalPool: true }),
    errorFormat: "minimal",
  });
}

export function getDb(): PrismaClient {
  globalForPrisma.prisma ??= createClient();
  return globalForPrisma.prisma;
}
