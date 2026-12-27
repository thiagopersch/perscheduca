/*
 * Cria uma rede e convida o primeiro administrador.
 *   npm run tenant:create -- "Nome da rede" admin@escola.com.br
 */
import { existsSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (existsSync(".env")) process.loadEnvFile(".env");

async function main() {
  const [name, email] = process.argv.slice(2);
  if (!name?.trim() || !email?.includes("@")) {
    console.error('Uso: npm run tenant:create -- "Nome da rede" e-mail@do.administrador');
    process.exit(1);
  }
  const { inviteFirstAdmin } = await import("../src/modules/identity/service");

  /* Só o dono das tabelas pode criar redes. */
  const owner = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.MIGRATION_DATABASE_URL }),
  });
  const tenant = await owner.tenant.create({ data: { name: name.trim() } });
  await owner.$disconnect();

  const { token, emailSent } = await inviteFirstAdmin(tenant.id, email);
  console.log(
    emailSent
      ? "Rede criada. O convite foi enviado por e-mail."
      : `Rede criada. Ela ainda não tem e-mail configurado. Envie este link ao administrador:\n${new URL(`/convite/${token}`, process.env.BETTER_AUTH_URL)}`,
  );
  process.exit(0);
}

void main();
