import "server-only";
import { PgBoss } from "pg-boss";
import { env } from "@/lib/env";
import { describeError, logger } from "@/lib/logger";

/* Fila no próprio PostgreSQL. Uma instância por processo, também no `next dev`. */
const shared = globalThis as { boss?: Promise<PgBoss> };

async function start() {
  const boss = new PgBoss({
    connectionString: env().DATABASE_URL,
    schema: "pgboss",
    createSchema: false,
  });
  boss.on("error", (error) => logger.error("queue.error", describeError(error)));
  await boss.start();
  return boss;
}

export function getQueue() {
  shared.boss ??= start().catch((error: unknown) => {
    shared.boss = undefined;
    throw error;
  });
  return shared.boss;
}
