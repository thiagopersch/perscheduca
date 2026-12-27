import { beforeAll, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import { isInternalAddress } from "@/lib/hosts";
import type { Actor } from "@/lib/authorization";
import { withTenant } from "@/lib/tenant";
import { createActor } from "../../../test/actors";
import { admin, createTenant } from "../../../test/database";
import {
  generatePushKeys,
  getMailConfig,
  getPushConfig,
  getSettings,
  getStorageConfig,
  saveEmailSettings,
  savePaymentSettings,
  saveStorageSettings,
} from "./service";

let network: Actor;
let other: Actor;

beforeAll(async () => {
  network = await createActor((await createTenant()).id, "NETWORK_ADMIN");
  other = await createActor((await createTenant()).id, "NETWORK_ADMIN");
});

const email = {
  host: "smtp.exemplo.test",
  port: "587",
  secure: "false",
  user: "remetente",
  password: "senha-do-smtp-ficticia",
  from: "Escola <contato@exemplo.test>",
};

describe("criptografia", () => {
  it("abre só com o mesmo contexto e não repete o texto cifrado", () => {
    const first = encryptSecret("valor", "a:campo");

    expect(decryptSecret(first, "a:campo")).toBe("valor");
    expect(encryptSecret("valor", "a:campo")).not.toBe(first);
    expect(() => decryptSecret(first, "b:campo")).toThrow();
  });
});

describe("configurações da rede", () => {
  it("guarda os segredos cifrados e não os devolve para a tela", async () => {
    await saveEmailSettings(network, email);
    await saveStorageSettings(network, {
      endpoint: "https://arquivos.exemplo.test",
      region: "",
      bucket: "escola",
      accessKeyId: "chave",
      secretAccessKey: "segredo-do-armazenamento-ficticio",
    });
    await savePaymentSettings(network, { webhookSecret: "segredo-do-webhook-ficticio-0000000" });
    await generatePushKeys(network, { subject: "mailto:contato@exemplo.test" });

    const stored = JSON.stringify(
      await admin.networkSettings.findUniqueOrThrow({ where: { tenantId: network.tenantId } }),
    );
    const view = JSON.stringify(await getSettings(network));
    const { privateKey } = (await getPushConfig(network.tenantId))!;

    for (const value of [
      email.password,
      "segredo-do-armazenamento-ficticio",
      "segredo-do-webhook-ficticio-0000000",
      privateKey,
    ]) {
      expect(stored).not.toContain(value);
      expect(view).not.toContain(value);
    }
    expect(view).not.toContain("Encrypted");
    expect((await getMailConfig(network.tenantId))?.auth?.pass).toBe(email.password);
    expect((await getStorageConfig(network.tenantId))?.bucket).toBe("escola");
  });

  it("senha em branco mantém a guardada, mas não se o destino mudar", async () => {
    await saveEmailSettings(network, { ...email, password: "" });
    expect((await getMailConfig(network.tenantId))?.auth?.pass).toBe(email.password);

    await expect(
      saveEmailSettings(network, { ...email, host: "outro.exemplo.test", password: "" }),
    ).rejects.toThrow("O destino mudou");
  });

  it("uma rede não enxerga a configuração da outra", async () => {
    expect((await getSettings(other)).email.configured).toBe(false);
    const rows = await withTenant(other.tenantId, (tx) => tx.networkSettings.findMany());
    expect(rows).toEqual([]);
  });

  it("só o admin da rede acessa", async () => {
    const secretary = await createActor(network.tenantId, "SECRETARY");

    await expect(getSettings(secretary)).rejects.toThrow("perfil");
    await expect(saveEmailSettings(secretary, email)).rejects.toThrow("perfil");
  });

  it("registra a alteração na auditoria sem valores", async () => {
    const logs = await admin.auditLog.findMany({
      where: { tenantId: network.tenantId, action: "settings.updated" },
    });

    expect(logs.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(logs)).not.toContain("exemplo.test");
  });
});

describe("endereços internos", () => {
  it("reconhece rede local e libera endereço público", () => {
    for (const address of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.0.1", "::1"]) {
      expect(isInternalAddress(address)).toBe(true);
    }
    expect(isInternalAddress("8.8.8.8")).toBe(false);
  });
});
