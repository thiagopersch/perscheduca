/* CreateEnum */
CREATE TYPE "consent_purpose" AS ENUM ('IMAGE', 'OPTIONAL_COMMUNICATION', 'HEALTH_DATA');

/* AlterTable */
ALTER TABLE "class_groups" ADD COLUMN     "archived_at" TIMESTAMPTZ,
ADD COLUMN     "room_id" UUID;

/* AlterTable */
ALTER TABLE "courses" ADD COLUMN     "archived_at" TIMESTAMPTZ;

/* AlterTable */
ALTER TABLE "grade_levels" ADD COLUMN     "archived_at" TIMESTAMPTZ;

/* AlterTable */
ALTER TABLE "schools" ADD COLUMN     "archived_at" TIMESTAMPTZ;

/* AlterTable */
ALTER TABLE "students" ADD COLUMN     "anonymized_at" TIMESTAMPTZ,
ADD COLUMN     "archived_at" TIMESTAMPTZ;

/* AlterTable */
ALTER TABLE "subjects" ADD COLUMN     "archived_at" TIMESTAMPTZ;

/* AlterTable */
ALTER TABLE "teachers" ADD COLUMN     "archived_at" TIMESTAMPTZ;

/* CreateTable */
CREATE TABLE "rooms" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,
    "archived_at" TIMESTAMPTZ,

    CONSTRAINT "rooms_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "consents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "purpose" "consent_purpose" NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

/* CreateIndex */
CREATE UNIQUE INDEX "rooms_tenant_id_id_key" ON "rooms"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "rooms_school_id_name_key" ON "rooms"("school_id", "name");

/* CreateIndex */
CREATE INDEX "consents_student_id_idx" ON "consents"("student_id");

/* AddForeignKey */
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_tenant_id_room_id_fkey" FOREIGN KEY ("tenant_id", "room_id") REFERENCES "rooms"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "consents" ADD CONSTRAINT "consents_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


/* Consentimento é histórico: só inclusão. */
REVOKE UPDATE, DELETE ON "consents" FROM persch_app;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['rooms', 'consents']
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
