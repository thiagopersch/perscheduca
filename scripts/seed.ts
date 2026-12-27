/*
 * Cria a primeira rede e o administrador com ADMIN_EMAIL e ADMIN_PASSWORD.
 *   npm run db:seed                  à mão, quantas vezes quiser
 *   npm run db:seed -- --first-run   no build: só age se o banco estiver vazio
 */
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { bootstrapAdmin } from "../src/modules/identity/bootstrap";

if (existsSync(".env")) process.loadEnvFile(".env");

const MESSAGES = {
  created: "Administrador criado. Entre com ADMIN_EMAIL e ADMIN_PASSWORD.",
  unchanged: "O administrador já existe. Nada mudou, nem a senha.",
  skipped: "O banco já tem dados: o seed inicial não rodou.",
};

async function main() {
  const firstRun = process.argv.includes("--first-run");
  const { MIGRATION_DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.log("Administrador não criado: defina ADMIN_EMAIL e ADMIN_PASSWORD.");
    process.exit(firstRun ? 0 : 1);
  }

  /* Só o dono das tabelas pode criar redes. */
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: MIGRATION_DATABASE_URL }),
  });
  const result = await bootstrapAdmin(db, process.env, { onlyIfEmpty: firstRun });
  await db.$disconnect();
  console.log(MESSAGES[result]);
}

main().catch((error: unknown) => {
  /* Sem os valores recebidos: eles incluem e-mail e senha. */
  console.error(
    "Não foi possível criar o administrador:",
    error instanceof Error ? error.message : "",
  );
  process.exit(1);
});
