/* Regras de frequência e notas que o Prisma não declara. */

/* Uma chamada por turma e dia (série por dia) ou por turma, disciplina e dia (série por aula). */
CREATE UNIQUE INDEX "lessons_one_per_day"
  ON "lessons" ("class_group_id", "date")
  WHERE "subject_id" IS NULL;

CREATE UNIQUE INDEX "lessons_one_per_subject_day"
  ON "lessons" ("class_group_id", "subject_id", "date")
  WHERE "subject_id" IS NOT NULL;

/* O histórico de reaberturas só aceita inclusão. */
REVOKE UPDATE, DELETE ON "period_reopenings" FROM persch_app;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'lessons', 'attendance_records', 'sync_operations', 'assessments', 'scores',
    'term_recoveries', 'final_exams', 'term_results', 'period_closings', 'period_reopenings'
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
