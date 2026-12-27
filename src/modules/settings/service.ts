import "server-only";
import { generateVAPIDKeys } from "web-push";
import { recordAction } from "@/lib/audit";
import { authorize, type Actor } from "@/lib/authorization";
import { DomainError } from "@/lib/errors";
import { assertPublicHost } from "@/lib/hosts";
import { decryptSecret, encryptSecret } from "@/lib/secrets";
import { withTenant, type TenantTransaction } from "@/lib/tenant";
import {
  emailSettingsSchema,
  paymentSettingsSchema,
  pushSettingsSchema,
  storageSettingsSchema,
} from "./schemas";

type SecretField = "smtpPassword" | "storageSecret" | "pushPrivateKey" | "webhookSecret";

const context = (tenantId: string, field: SecretField) => `${tenantId}:${field}`;

function find(tenantId: string) {
  return withTenant(tenantId, (tx) => tx.networkSettings.findUnique({ where: { tenantId } }));
}

/* ---------- Tela: nunca devolve segredos, só se existem ---------- */

export async function getSettings(actor: Actor) {
  authorize(actor, "settings.manage");
  const row = await find(actor.tenantId);
  return {
    email: {
      host: row?.smtpHost ?? "",
      port: row?.smtpPort ?? 587,
      secure: row?.smtpSecure ?? false,
      user: row?.smtpUser ?? "",
      from: row?.mailFrom ?? "",
      hasPassword: Boolean(row?.smtpPasswordEncrypted),
      configured: Boolean(row?.smtpHost),
    },
    storage: {
      endpoint: row?.storageEndpoint ?? "",
      region: row?.storageRegion ?? "",
      bucket: row?.storageBucket ?? "",
      accessKeyId: row?.storageAccessKeyId ?? "",
      configured: Boolean(row?.storageSecretEncrypted),
    },
    push: {
      publicKey: row?.pushPublicKey ?? null,
      subject: row?.pushSubject ?? "",
    },
    payment: { configured: Boolean(row?.webhookSecretEncrypted) },
  };
}

/* ---------- Gravação ---------- */

type Change = Omit<Parameters<TenantTransaction["networkSettings"]["update"]>[0]["data"], "tenant">;

async function store(tx: TenantTransaction, actor: Actor, section: string, data: Change) {
  const { tenantId } = actor;
  await tx.networkSettings.upsert({
    where: { tenantId },
    create: { ...(data as Record<string, never>), tenantId },
    update: data,
  });
  await recordAction(tx, actor, "settings.updated", "NetworkSettings", tenantId, { section });
}

/*
 * Ao trocar o destino, o segredo precisa ser digitado de novo: assim ninguém
 * redireciona para outro servidor uma senha que não conhece.
 */
function keptSecret(
  typed: string,
  stored: string | null | undefined,
  sameDestination: boolean,
  encryptionContext: string,
) {
  if (typed) return encryptSecret(typed, encryptionContext);
  if (!stored) return null;
  if (!sameDestination) {
    throw new DomainError("secret_required", "O destino mudou: digite a senha ou chave de novo.");
  }
  return stored;
}

export async function saveEmailSettings(actor: Actor, input: unknown) {
  authorize(actor, "settings.manage");
  const data = emailSettingsSchema.parse(input);
  await assertPublicHost(data.host);
  await withTenant(actor.tenantId, async (tx) => {
    const current = await tx.networkSettings.findUnique({ where: { tenantId: actor.tenantId } });
    const password = data.user
      ? keptSecret(
          data.password,
          current?.smtpPasswordEncrypted,
          current?.smtpHost === data.host && current?.smtpUser === data.user,
          context(actor.tenantId, "smtpPassword"),
        )
      : null;
    if (data.user && !password) {
      throw new DomainError("secret_required", "Digite a senha do usuário informado.");
    }
    await store(tx, actor, "email", {
      smtpHost: data.host,
      smtpPort: data.port,
      smtpSecure: data.secure === "true",
      smtpUser: data.user || null,
      smtpPasswordEncrypted: password,
      mailFrom: data.from,
    });
  });
}

export async function saveStorageSettings(actor: Actor, input: unknown) {
  authorize(actor, "settings.manage");
  const data = storageSettingsSchema.parse(input);
  await assertPublicHost(new URL(data.endpoint).hostname);
  await withTenant(actor.tenantId, async (tx) => {
    const current = await tx.networkSettings.findUnique({ where: { tenantId: actor.tenantId } });
    const secretKey = keptSecret(
      data.secretAccessKey,
      current?.storageSecretEncrypted,
      current?.storageEndpoint === data.endpoint &&
        current?.storageAccessKeyId === data.accessKeyId,
      context(actor.tenantId, "storageSecret"),
    );
    if (!secretKey) throw new DomainError("secret_required", "Digite a chave secreta.");
    await store(tx, actor, "storage", {
      storageEndpoint: data.endpoint,
      storageRegion: data.region || null,
      storageBucket: data.bucket,
      storageAccessKeyId: data.accessKeyId,
      storageSecretEncrypted: secretKey,
    });
  });
}

/* O par de chaves é gerado aqui; a privada nunca é mostrada. */
export async function generatePushKeys(actor: Actor, input: unknown) {
  authorize(actor, "settings.manage");
  const { subject } = pushSettingsSchema.parse(input);
  const keys = generateVAPIDKeys();
  await withTenant(actor.tenantId, async (tx) => {
    await store(tx, actor, "push", {
      pushSubject: subject,
      pushPublicKey: keys.publicKey,
      pushPrivateKeyEncrypted: encryptSecret(
        keys.privateKey,
        context(actor.tenantId, "pushPrivateKey"),
      ),
    });
    /* Inscrições feitas com a chave anterior deixam de funcionar. */
    await tx.pushSubscription.deleteMany({});
  });
}

export async function savePaymentSettings(actor: Actor, input: unknown) {
  authorize(actor, "settings.manage");
  const { webhookSecret } = paymentSettingsSchema.parse(input);
  await withTenant(actor.tenantId, (tx) =>
    store(tx, actor, "payment", {
      webhookSecretEncrypted: encryptSecret(
        webhookSecret,
        context(actor.tenantId, "webhookSecret"),
      ),
    }),
  );
}

/* ---------- Uso no servidor: aqui os segredos são abertos ---------- */

export async function getMailConfig(tenantId: string) {
  const row = await find(tenantId);
  if (!row?.smtpHost || !row.smtpPort || !row.mailFrom) return null;
  return {
    host: row.smtpHost,
    port: row.smtpPort,
    secure: row.smtpSecure,
    from: row.mailFrom,
    auth:
      row.smtpUser && row.smtpPasswordEncrypted
        ? {
            user: row.smtpUser,
            pass: decryptSecret(row.smtpPasswordEncrypted, context(tenantId, "smtpPassword")),
          }
        : undefined,
  };
}

export async function getStorageConfig(tenantId: string) {
  const row = await find(tenantId);
  if (
    !row?.storageEndpoint ||
    !row.storageBucket ||
    !row.storageAccessKeyId ||
    !row.storageSecretEncrypted
  ) {
    return null;
  }
  return {
    endpoint: row.storageEndpoint,
    region: row.storageRegion ?? "us-east-1",
    bucket: row.storageBucket,
    accessKeyId: row.storageAccessKeyId,
    secretAccessKey: decryptSecret(row.storageSecretEncrypted, context(tenantId, "storageSecret")),
  };
}

export async function getPushPublicKey(tenantId: string) {
  return (await find(tenantId))?.pushPublicKey ?? null;
}

export async function getPushConfig(tenantId: string) {
  const row = await find(tenantId);
  if (!row?.pushPublicKey || !row.pushPrivateKeyEncrypted || !row.pushSubject) return null;
  return {
    publicKey: row.pushPublicKey,
    privateKey: decryptSecret(row.pushPrivateKeyEncrypted, context(tenantId, "pushPrivateKey")),
    subject: row.pushSubject,
  };
}

export async function getWebhookSecret(tenantId: string) {
  const stored = (await find(tenantId))?.webhookSecretEncrypted;
  return stored ? decryptSecret(stored, context(tenantId, "webhookSecret")) : null;
}
