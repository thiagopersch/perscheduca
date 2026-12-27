/* Integrações por rede. A chave primária (tenant_id) é o índice de todas as consultas. */
CREATE TABLE "network_settings" (
    "tenant_id" UUID NOT NULL,
    "smtp_host" TEXT,
    "smtp_port" INTEGER,
    "smtp_secure" BOOLEAN NOT NULL DEFAULT false,
    "smtp_user" TEXT,
    "smtp_password_encrypted" TEXT,
    "mail_from" TEXT,
    "storage_endpoint" TEXT,
    "storage_region" TEXT,
    "storage_bucket" TEXT,
    "storage_access_key_id" TEXT,
    "storage_secret_encrypted" TEXT,
    "push_public_key" TEXT,
    "push_private_key_encrypted" TEXT,
    "push_subject" TEXT,
    "webhook_secret_encrypted" TEXT,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "network_settings_pkey" PRIMARY KEY ("tenant_id")
);

ALTER TABLE "network_settings" ADD CONSTRAINT "network_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* A linha é só atualizada; a aplicação não apaga. */
REVOKE DELETE ON "network_settings" FROM persch_app;

ALTER TABLE "network_settings" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "tenant_isolation" ON "network_settings"
  USING ("network_settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("network_settings"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);
