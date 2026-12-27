import "server-only";
import { randomUUID } from "node:crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import { sendPasswordResetEmail } from "@/lib/email";
import { env } from "@/lib/env";
import { describeError, logger } from "@/lib/logger";
import { MIN_PASSWORD_LENGTH } from "@/modules/identity/schemas";

function createAuth() {
  return betterAuth({
    secret: env().BETTER_AUTH_SECRET,
    baseURL: env().BETTER_AUTH_URL,
    database: prismaAdapter(getDb(), { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      /* Contas só nascem de convite. */
      disableSignUp: true,
      minPasswordLength: MIN_PASSWORD_LENGTH,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        /* Sem await: o tempo de resposta não revela se o e-mail existe. */
        void sendPasswordResetEmail({ to: user.email, url }).catch((error: unknown) => {
          logger.error("auth.reset_email_failed", describeError(error));
        });
      },
    },
    session: {
      additionalFields: {
        activeMembershipId: { type: "string", required: false, input: false },
      },
    },
    /* "uuid" faria o banco gerar o id; as tabelas esperam o valor pronto. */
    advanced: { database: { generateId: () => randomUUID() } },
    /* Sem isto a biblioteca imprime o erro inteiro, com token e endereço IP. */
    onAPIError: { throw: true },
    /* As mensagens da biblioteca podem trazer e-mail; só o nível é registrado. */
    logger: {
      log: (level) => {
        if (level === "error" || level === "warn") logger[level]("auth.library");
      },
    },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  instance ??= createAuth();
  return instance;
}
