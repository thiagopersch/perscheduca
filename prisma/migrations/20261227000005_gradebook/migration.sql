/* CreateEnum */
CREATE TYPE "attendance_mode" AS ENUM ('DAILY', 'PER_LESSON');

/* AlterTable */
ALTER TABLE "academic_years" ADD COLUMN     "exam_passing_average" DECIMAL(4,2) NOT NULL DEFAULT 5,
ADD COLUMN     "minimum_attendance" INTEGER NOT NULL DEFAULT 75,
ADD COLUMN     "passing_average" DECIMAL(4,2) NOT NULL DEFAULT 6;

/* AlterTable */
ALTER TABLE "grade_levels" ADD COLUMN     "attendance_mode" "attendance_mode" NOT NULL DEFAULT 'PER_LESSON';

/* CreateTable */
CREATE TABLE "lessons" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "subject_id" UUID,
    "date" DATE NOT NULL,
    "periods" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "attendance_records" (
    "tenant_id" UUID NOT NULL,
    "lesson_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "present" BOOLEAN NOT NULL,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("lesson_id","enrollment_id")
);

/* CreateTable */
CREATE TABLE "sync_operations" (
    "tenant_id" UUID NOT NULL,
    "key" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_operations_pkey" PRIMARY KEY ("tenant_id","key")
);

/* CreateTable */
CREATE TABLE "assessments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "weight" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "scores" (
    "tenant_id" UUID NOT NULL,
    "assessment_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "value" DECIMAL(4,2) NOT NULL,

    CONSTRAINT "scores_pkey" PRIMARY KEY ("assessment_id","enrollment_id")
);

/* CreateTable */
CREATE TABLE "term_recoveries" (
    "tenant_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "value" DECIMAL(4,2) NOT NULL,

    CONSTRAINT "term_recoveries_pkey" PRIMARY KEY ("enrollment_id","subject_id","term_id")
);

/* CreateTable */
CREATE TABLE "final_exams" (
    "tenant_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "value" DECIMAL(4,2) NOT NULL,

    CONSTRAINT "final_exams_pkey" PRIMARY KEY ("enrollment_id","subject_id")
);

/* CreateTable */
CREATE TABLE "term_results" (
    "tenant_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "average" DECIMAL(4,1) NOT NULL,

    CONSTRAINT "term_results_pkey" PRIMARY KEY ("enrollment_id","subject_id","term_id")
);

/* CreateTable */
CREATE TABLE "period_closings" (
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,
    "closed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "period_closings_pkey" PRIMARY KEY ("class_group_id","term_id")
);

/* CreateTable */
CREATE TABLE "period_reopenings" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "term_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "period_reopenings_pkey" PRIMARY KEY ("id")
);

/* CreateIndex */
CREATE INDEX "lessons_class_group_id_date_idx" ON "lessons"("class_group_id", "date");

/* CreateIndex */
CREATE UNIQUE INDEX "lessons_tenant_id_id_key" ON "lessons"("tenant_id", "id");

/* CreateIndex */
CREATE INDEX "attendance_records_enrollment_id_idx" ON "attendance_records"("enrollment_id");

/* CreateIndex */
CREATE INDEX "assessments_class_group_id_subject_id_term_id_idx" ON "assessments"("class_group_id", "subject_id", "term_id");

/* CreateIndex */
CREATE UNIQUE INDEX "assessments_tenant_id_id_key" ON "assessments"("tenant_id", "id");

/* CreateIndex */
CREATE INDEX "scores_enrollment_id_idx" ON "scores"("enrollment_id");

/* CreateIndex */
CREATE INDEX "period_reopenings_class_group_id_term_id_idx" ON "period_reopenings"("class_group_id", "term_id");

/* CreateIndex */
CREATE UNIQUE INDEX "terms_tenant_id_id_key" ON "terms"("tenant_id", "id");

/* AddForeignKey */
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_tenant_id_lesson_id_fkey" FOREIGN KEY ("tenant_id", "lesson_id") REFERENCES "lessons"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "scores" ADD CONSTRAINT "scores_tenant_id_assessment_id_fkey" FOREIGN KEY ("tenant_id", "assessment_id") REFERENCES "assessments"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "scores" ADD CONSTRAINT "scores_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "term_recoveries" ADD CONSTRAINT "term_recoveries_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "term_recoveries" ADD CONSTRAINT "term_recoveries_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "term_recoveries" ADD CONSTRAINT "term_recoveries_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "final_exams" ADD CONSTRAINT "final_exams_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "final_exams" ADD CONSTRAINT "final_exams_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "term_results" ADD CONSTRAINT "term_results_tenant_id_enrollment_id_fkey" FOREIGN KEY ("tenant_id", "enrollment_id") REFERENCES "enrollments"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "period_closings" ADD CONSTRAINT "period_closings_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "period_closings" ADD CONSTRAINT "period_closings_tenant_id_term_id_fkey" FOREIGN KEY ("tenant_id", "term_id") REFERENCES "terms"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
