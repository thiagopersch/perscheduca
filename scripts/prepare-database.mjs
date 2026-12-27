/*
 * Antes do build (`npm run build`): aplica as migrations pendentes e, só no banco
 * vazio, cria o primeiro administrador. Não cria o servidor nem os usuários do banco.
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");

const { MIGRATION_DATABASE_URL, VERCEL_ENV } = process.env;

function skip(reason) {
  console.log(`Migrations não aplicadas: ${reason}`);
  process.exit(0);
}

/* Uma pré-visualização não pode alterar o banco que a produção usa. */
if (VERCEL_ENV === "preview") skip("build de pré-visualização.");

if (!MIGRATION_DATABASE_URL) {
  /* Publicar código novo sobre tabelas antigas é pior do que falhar o build. */
  if (VERCEL_ENV === "production") {
    console.error("Defina MIGRATION_DATABASE_URL na Vercel.");
    process.exit(1);
  }
  skip("MIGRATION_DATABASE_URL não definida.");
}

execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "inherit" });
execFileSync("npm", ["run", "db:seed", "--", "--first-run"], { stdio: "inherit" });
