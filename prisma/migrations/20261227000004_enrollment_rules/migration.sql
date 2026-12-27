/* Regras da matrícula que o Prisma não declara: unicidade parcial, histórico e RLS. */

/* Um aluno tem no máximo uma matrícula ativa por ano na rede. */
CREATE UNIQUE INDEX "enrollments_one_active_per_year"
  ON "enrollments" ("student_id", "year")
  WHERE "status" = 'ACTIVE';

/* O histórico só aceita inclusão. */
REVOKE UPDATE, DELETE ON "enrollment_history" FROM persch_app;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'class_groups', 'teaching_assignments', 'enrollments', 'enrollment_history'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format(
      'CREATE POLICY "tenant_isolation" ON %I
         USING (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)
         WITH CHECK (tenant_id = nullif(current_setting(''app.tenant_id'', true), '''')::uuid)',
      table_name
    );
  END LOOP;
END
$$;
