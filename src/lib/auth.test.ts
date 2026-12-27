import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { admin } from "../../test/database";

process.env.BETTER_AUTH_SECRET ??= "segredo-usado-somente-nos-testes-0000";
process.env.SMTP_URL ??= "smtp://localhost:1025";
process.env.MAIL_FROM ??= "nao-responda@exemplo.test";

const PASSWORD = "senha-de-teste-123";
const id = randomUUID();
const email = `${id}@exemplo.test`;

function post(path: string, body: unknown) {
  const origin = process.env.BETTER_AUTH_URL ?? "";
  return getAuth().handler(
    new Request(`${origin}/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify(body),
    }),
  );
}

beforeAll(async () => {
  await admin.user.create({
    data: {
      id,
      name: "Pessoa de Teste",
      email,
      accounts: {
        create: {
          id: randomUUID(),
          accountId: id,
          providerId: "credential",
          password: await hashPassword(PASSWORD),
        },
      },
    },
  });
});

afterAll(async () => {
  await admin.$disconnect();
  await getDb().$disconnect();
});

describe("autenticação", () => {
  it("entra com e-mail e senha e grava a sessão", async () => {
    const response = await post("/sign-in/email", { email, password: PASSWORD });

    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toContain("session_token");
    expect(await admin.session.count({ where: { userId: id } })).toBe(1);
  });

  it("recusa senha errada", async () => {
    const response = await post("/sign-in/email", { email, password: "senha-errada-123" });

    expect(response.status).toBe(401);
  });

  it("não permite criar conta sem convite", async () => {
    const other = `${randomUUID()}@exemplo.test`;
    const response = await post("/sign-up/email", {
      email: other,
      password: PASSWORD,
      name: "Sem Convite",
    });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await admin.user.count({ where: { email: other } })).toBe(0);
  });
});
