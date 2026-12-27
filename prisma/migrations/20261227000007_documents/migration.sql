/* CreateEnum */
CREATE TYPE "batch_status" AS ENUM ('PENDING', 'DONE', 'FAILED');

/* CreateTable */
CREATE TABLE "document_batches" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "status" "batch_status" NOT NULL DEFAULT 'PENDING',
    "requested_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_batches_pkey" PRIMARY KEY ("id")
);

/* CreateIndex */
CREATE INDEX "document_batches_class_group_id_idx" ON "document_batches"("class_group_id");

/* AddForeignKey */
ALTER TABLE "document_batches" ADD CONSTRAINT "document_batches_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "document_batches" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "document_batches"
  USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

/* A fila cria as próprias tabelas neste esquema, com o usuário da aplicação. */
CREATE SCHEMA IF NOT EXISTS pgboss;
GRANT USAGE, CREATE ON SCHEMA pgboss TO persch_app;
