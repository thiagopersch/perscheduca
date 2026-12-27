/* Row Level Security das tabelas da Fase 1. As permissões vêm dos privilégios padrão. */
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'schools', 'membership_schools', 'invitation_schools', 'academic_years', 'terms',
    'calendar_days', 'courses', 'grade_levels', 'subjects', 'curriculum', 'students',
    'guardians', 'student_guardians', 'teachers', 'teacher_schools', 'teacher_subjects'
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
