import { randomUUID } from "node:crypto";
import { verifyPassword } from "better-auth/crypto";
import { afterAll, describe, expect, it } from "vitest";
import { admin, createTenant } from "../../../test/database";
import { bootstrapAdmin } from "./bootstrap";

const input = () => ({
  ADMIN_EMAIL: `${randomUUID()}@exemplo.test`,
  ADMIN_PASSWORD: "senha-de-teste-123",
  ADMIN_NETWORK_NAME: `Rede ${randomUUID()}`,
});

afterAll(async () => {
  await admin.$disconnect();
});

describe("administrador inicial", () => {
  it("cria a rede e o administrador uma vez, sem trocar a senha depois", async () => {
    const data = input();
    expect(await bootstrapAdmin(admin, data)).toBe("created");
    expect(await bootstrapAdmin(admin, { ...data, ADMIN_PASSWORD: "outra-senha-456" })).toBe(
      "unchanged",
    );

    const user = await admin.user.findUniqueOrThrow({
      where: { email: data.ADMIN_EMAIL },
      include: { accounts: true, memberships: true },
    });
    expect(user.memberships.map((item) => item.role)).toEqual(["NETWORK_ADMIN"]);
    expect(user.accounts).toHaveLength(1);
    const hash = user.accounts[0].password ?? "";
    expect(await verifyPassword({ hash, password: data.ADMIN_PASSWORD })).toBe(true);
  });

  it("no primeiro uso não age em banco que já tem rede", async () => {
    await createTenant();
    const data = input();
    expect(await bootstrapAdmin(admin, data, { onlyIfEmpty: true })).toBe("skipped");
    expect(await admin.user.count({ where: { email: data.ADMIN_EMAIL } })).toBe(0);
  });

  it("recusa senha curta", async () => {
    await expect(bootstrapAdmin(admin, { ...input(), ADMIN_PASSWORD: "curta" })).rejects.toThrow();
  });
});
