import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { emailSchema, passwordSchema } from "@/modules/identity/schemas";

/*
 * Primeira rede e primeiro administrador, a partir das variáveis de ambiente.
 * Não há quem autenticar: só quem tem a conexão do dono das tabelas executa.
 */
export const bootstrapSchema = z.object({
  ADMIN_EMAIL: emailSchema,
  ADMIN_PASSWORD: passwordSchema,
  ADMIN_NAME: z.string().trim().min(1).default("Administrador"),
  ADMIN_NETWORK_NAME: z.string().trim().min(1).default("Rede PerschEduca"),
});

export type BootstrapResult = "created" | "unchanged" | "skipped";

export async function bootstrapAdmin(
  db: PrismaClient,
  input: unknown,
  options: { onlyIfEmpty?: boolean } = {},
): Promise<BootstrapResult> {
  const data = bootstrapSchema.parse(input);
  const passwordHash = await hashPassword(data.ADMIN_PASSWORD);

  /* Tudo ou nada: uma rede sem administrador impediria a próxima tentativa. */
  return db.$transaction(async (tx) => {
    if (options.onlyIfEmpty && (await tx.tenant.count())) return "skipped";

    const tenant =
      (await tx.tenant.findFirst({ where: { name: data.ADMIN_NETWORK_NAME } })) ??
      (await tx.tenant.create({ data: { name: data.ADMIN_NETWORK_NAME } }));
    const user = await tx.user.upsert({
      where: { email: data.ADMIN_EMAIL },
      create: {
        id: randomUUID(),
        email: data.ADMIN_EMAIL,
        name: data.ADMIN_NAME,
        emailVerified: true,
      },
      update: {},
    });

    let changed = false;
    /* Uma senha já escolhida nunca é trocada pela do ambiente. */
    if (!(await tx.account.count({ where: { userId: user.id, providerId: "credential" } }))) {
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: user.id,
          providerId: "credential",
          userId: user.id,
          password: passwordHash,
        },
      });
      changed = true;
    }
    const key = { userId: user.id, tenantId: tenant.id, role: "NETWORK_ADMIN" as const };
    if (!(await tx.membership.count({ where: key }))) {
      const membership = await tx.membership.create({ data: key });
      await tx.auditLog.create({
        data: {
          tenantId: tenant.id,
          actorUserId: null,
          action: "membership.bootstrap",
          entity: "Membership",
          entityId: membership.id,
        },
      });
      changed = true;
    }
    return changed ? "created" : "unchanged";
  });
}
