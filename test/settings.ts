import { encryptSecret } from "@/lib/secrets";
import { localServices } from "../scripts/local-services";
import { admin } from "./database";

/* Liga os serviços locais para uma rede de teste. */
export function configureServices(tenantId: string, webhookSecret: string) {
  const data = {
    ...localServices(tenantId),
    webhookSecretEncrypted: encryptSecret(webhookSecret, `${tenantId}:webhookSecret`),
  };
  return admin.networkSettings.upsert({
    where: { tenantId },
    create: { tenantId, ...data },
    update: data,
  });
}
