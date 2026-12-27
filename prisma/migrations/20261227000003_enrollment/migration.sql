/* CreateEnum */
CREATE TYPE "shift" AS ENUM ('MORNING', 'AFTERNOON', 'EVENING', 'FULL_TIME');

/* CreateEnum */
CREATE TYPE "enrollment_status" AS ENUM ('ACTIVE', 'TRANSFERRED', 'CANCELLED');

/* CreateEnum */
CREATE TYPE "enrollment_event" AS ENUM ('ENROLLED', 'CLASS_CHANGED', 'TRANSFERRED', 'CANCELLED');

/* CreateTable */
CREATE TABLE "class_groups" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "grade_level_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "shift" "shift" NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "class_groups_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "teaching_assignments" (
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,

    CONSTRAINT "teaching_assignments_pkey" PRIMARY KEY ("class_group_id","subject_id")
);

/* CreateTable */
CREATE TABLE "enrollments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "status" "enrollment_status" NOT NULL DEFAULT 'ACTIVE',
    "started_on" DATE NOT NULL,
    "ended_on" DATE,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "enrollment_history" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "event" "enrollment_event" NOT NULL,
    "class_name" TEXT NOT NULL,
    "effective_on" DATE NOT NULL,
    "reason" TEXT,
    "actor_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_history_pkey" PRIMARY KEY ("id")
);

/* CreateIndex */
CREATE UNIQUE INDEX "class_groups_tenant_id_id_key" ON "class_groups"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "class_groups_academic_year_id_name_key" ON "class_groups"("academic_year_id", "name");

/* CreateIndex */
CREATE INDEX "enrollments_tenant_id_student_id_idx" ON "enrollments"("tenant_id", "student_id");

/* CreateIndex */
CREATE INDEX "enrollments_class_group_id_status_idx" ON "enrollments"("class_group_id", "status");

/* CreateIndex */
CREATE UNIQUE INDEX "enrollments_tenant_id_id_key" ON "enrollments"("tenant_id", "id");

/* CreateIndex */
CREATE INDEX "enrollment_history_tenant_id_enrollment_id_idx" ON "enrollment_history"("tenant_id", "enrollment_id");

/* AddForeignKey */
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "class_groups" ADD CONSTRAINT "class_groups_tenant_id_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teaching_assignments" ADD CONSTRAINT "teaching_assignments_tenant_id_teacher_id_fkey" FOREIGN KEY ("tenant_id", "teacher_id") REFERENCES "teachers"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "enrollment_history" ADD CONSTRAINT "enrollment_history_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
