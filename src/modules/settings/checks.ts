/*
 * Testes de conexão com o que está salvo. Fica fora de service.ts porque usa o
 * envio de e-mail e o armazenamento, que por sua vez leem a configuração de lá.
 */
import "server-only";
import { recordAction } from "@/lib/audit";
import { authorize, type Actor } from "@/lib/authorization";
import { sendTestEmail } from "@/lib/email";
import { DomainError } from "@/lib/errors";
import { assertPublicHost } from "@/lib/hosts";
import { describeError, logger } from "@/lib/logger";
import { checkStorage } from "@/lib/storage";
import { withTenant } from "@/lib/tenant";
import { getUserEmail } from "@/modules/identity/service";
import { getMailConfig, getStorageConfig } from "./service";

function record(actor: Actor, section: string, ok: boolean) {
  return withTenant(actor.tenantId, (tx) =>
    recordAction(tx, actor, "settings.tested", "NetworkSettings", actor.tenantId, { section, ok }),
  );
}

/* A resposta do servidor não vai para a tela: só o tipo da falha. */
function reason(error: unknown) {
  const { code, name } = (error ?? {}) as { code?: string; name?: string };
  if (code === "EAUTH") return "usuário ou senha recusados.";
  if (name === "NoSuchBucket") return "o bucket não existe.";
  if (name === "InvalidAccessKeyId" || name === "SignatureDoesNotMatch") {
    return "a chave foi recusada.";
  }
  if (name === "AccessDenied") return "a chave não tem permissão nesse bucket.";
  if (
    ["ECONNECTION", "ETIMEDOUT", "EDNS", "ESOCKET", "ECONNREFUSED", "ENOTFOUND"].includes(
      code ?? "",
    )
  ) {
    return "não foi possível conectar. Confira o endereço, a porta e a segurança.";
  }
  return "confira os dados e tente de novo.";
}

async function run(actor: Actor, section: string, label: string, check: () => Promise<void>) {
  try {
    await check();
  } catch (error) {
    logger.warn("settings.test_failed", describeError(error));
    await record(actor, section, false);
    throw new DomainError("test_failed", `${label} falhou: ${reason(error)}`);
  }
  await record(actor, section, true);
}

/* Só para o próprio administrador: o botão não envia para endereços digitados. */
export async function testEmailSettings(actor: Actor) {
  authorize(actor, "settings.manage");
  const config = await getMailConfig(actor.tenantId);
  if (!config) throw new DomainError("not_configured", "Salve o e-mail antes de testar.");
  await assertPublicHost(config.host);
  const to = await getUserEmail(actor.userId);
  if (!to) throw new DomainError("not_found", "Seu usuário não tem e-mail.");
  await run(actor, "email", "O envio", () => sendTestEmail({ tenantId: actor.tenantId, to }));
}

export async function testStorageSettings(actor: Actor) {
  authorize(actor, "settings.manage");
  const config = await getStorageConfig(actor.tenantId);
  if (!config) throw new DomainError("not_configured", "Salve o armazenamento antes de testar.");
  await assertPublicHost(new URL(config.endpoint).hostname);
  await run(actor, "storage", "O armazenamento", () => checkStorage(actor.tenantId));
}
