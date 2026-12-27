import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Actor } from "@/lib/authorization";
import { sendTestEmail } from "@/lib/email";
import { createActor } from "../../../test/actors";
import { admin, createTenant } from "../../../test/database";
import { configureServices } from "../../../test/settings";
import { testEmailSettings, testStorageSettings } from "./checks";

vi.mock("@/lib/email", () => ({ sendTestEmail: vi.fn() }));

let network: Actor;

beforeAll(async () => {
  network = await createActor((await createTenant()).id, "NETWORK_ADMIN");
});

describe("testes de conexão", () => {
  it("pede a configuração antes de testar", async () => {
    await expect(testEmailSettings(network)).rejects.toThrow("Salve o e-mail");
    await expect(testStorageSettings(network)).rejects.toThrow("Salve o armazenamento");
  });

  it("envia o e-mail para o próprio administrador e grava e apaga um arquivo", async () => {
    await configureServices(network.tenantId, "segredo-de-teste-com-32-caracteres!!");
    const { email } = await admin.user.findUniqueOrThrow({ where: { id: network.userId } });

    await testEmailSettings(network);
    await testStorageSettings(network);

    expect(sendTestEmail).toHaveBeenCalledWith({ tenantId: network.tenantId, to: email });
  });

  it("explica a falha sem repetir a resposta do servidor", async () => {
    vi.mocked(sendTestEmail).mockRejectedValueOnce(
      Object.assign(new Error("535 detalhe interno"), { code: "EAUTH" }),
    );

    await expect(testEmailSettings(network)).rejects.toThrow(
      "O envio falhou: usuário ou senha recusados.",
    );
  });

  it("só o admin da rede testa", async () => {
    const secretary = await createActor(network.tenantId, "SECRETARY");

    await expect(testEmailSettings(secretary)).rejects.toThrow("perfil");
    await expect(testStorageSettings(secretary)).rejects.toThrow("perfil");
  });
});
