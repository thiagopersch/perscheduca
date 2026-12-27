/*
 * Configuração das redes de desenvolvimento e de teste: Mailpit e armazenamento do
 * Docker. Os nomes *.localhost valem no computador e dentro do Docker Compose.
 */
import { encryptSecret } from "../src/lib/secrets";

export function localServices(tenantId: string) {
  return {
    smtpHost: "mail.localhost",
    smtpPort: 1025,
    mailFrom: "PerschEduca <nao-responda@persch.test>",
    storageEndpoint: process.env.S3_ENDPOINT ?? "http://s3.localhost:8333",
    storageBucket: process.env.S3_BUCKET ?? "persch",
    storageAccessKeyId: process.env.S3_ACCESS_KEY_ID ?? null,
    storageSecretEncrypted: process.env.S3_SECRET_ACCESS_KEY
      ? encryptSecret(process.env.S3_SECRET_ACCESS_KEY, `${tenantId}:storageSecret`)
      : null,
  };
}
