/*
 * Permissões do usuário da aplicação e Row Level Security.
 * Toda nova tabela com tenant_id precisa, na própria migration, de:
 *   ALTER TABLE ... ENABLE ROW LEVEL SECURITY;
 *   CREATE POLICY "tenant_isolation" ...
 * O teste src/lib/tenant.test.ts falha se isso for esquecido.
 */

GRANT USAGE ON SCHEMA "public" TO persch_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO persch_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO persch_app;

REVOKE ALL ON "_prisma_migrations" FROM persch_app;
/* Redes são criadas por tarefa administrativa, não pela aplicação. */
REVOKE INSERT, DELETE ON "tenants" FROM persch_app;
/* Auditoria só aceita inclusão. */
REVOKE UPDATE, DELETE ON "audit_logs" FROM persch_app;

/* current_setting volta a '' depois da transação; nullif evita erro de conversão. */
ALTER TABLE "tenants" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "tenants"
  USING ("tenants"."id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("tenants"."id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "invitations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "invitations"
  USING ("invitations"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("invitations"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "audit_logs"
  USING ("audit_logs"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK ("audit_logs"."tenant_id" = nullif(current_setting('app.tenant_id', true), '')::uuid);

/*
 * Quem abre um convite ainda não tem sessão. Esta função devolve apenas a rede
 * do convite cujo hash foi informado; o restante é lido dentro do RLS.
 */
CREATE FUNCTION "find_invitation_tenant"("p_token_hash" text) RETURNS uuid
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = "public", "pg_temp"
  AS $$
    SELECT "invitations"."tenant_id" FROM "invitations"
    WHERE "invitations"."token_hash" = "p_token_hash"
  $$;
REVOKE ALL ON FUNCTION "find_invitation_tenant"(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION "find_invitation_tenant"(text) TO persch_app;
