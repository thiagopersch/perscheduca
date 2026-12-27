/* CreateEnum */
CREATE TYPE "term_scheme" AS ENUM ('BIMESTER', 'TRIMESTER');

/* CreateEnum */
CREATE TYPE "calendar_day_kind" AS ENUM ('HOLIDAY', 'RECESS', 'EXTRA_SCHOOL_DAY');

/* CreateEnum */
CREATE TYPE "relationship" AS ENUM ('MOTHER', 'FATHER', 'GRANDPARENT', 'LEGAL_GUARDIAN', 'OTHER');

/* CreateTable */
CREATE TABLE "schools" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "inep_code" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "schools_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "membership_schools" (
    "tenant_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,

    CONSTRAINT "membership_schools_pkey" PRIMARY KEY ("membership_id","school_id")
);

/* CreateTable */
CREATE TABLE "invitation_schools" (
    "tenant_id" UUID NOT NULL,
    "invitation_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,

    CONSTRAINT "invitation_schools_pkey" PRIMARY KEY ("invitation_id","school_id")
);

/* CreateTable */
CREATE TABLE "academic_years" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "term_scheme" "term_scheme" NOT NULL,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "terms" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "starts_on" DATE NOT NULL,
    "ends_on" DATE NOT NULL,

    CONSTRAINT "terms_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "calendar_days" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" "calendar_day_kind" NOT NULL,
    "description" TEXT NOT NULL,

    CONSTRAINT "calendar_days_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "courses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "grade_levels" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "grade_levels_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "subjects" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "subjects_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "curriculum" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "academic_year_id" UUID NOT NULL,
    "grade_level_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "annual_hours" INTEGER NOT NULL,

    CONSTRAINT "curriculum_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "students" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "birth_date" DATE NOT NULL,
    "cpf" TEXT,
    "code" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "guardians" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "cpf" TEXT,
    "phone" TEXT,
    "email" TEXT,

    CONSTRAINT "guardians_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "student_guardians" (
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "guardian_id" UUID NOT NULL,
    "relationship" "relationship" NOT NULL,

    CONSTRAINT "student_guardians_pkey" PRIMARY KEY ("student_id","guardian_id")
);

/* CreateTable */
CREATE TABLE "teachers" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,

    CONSTRAINT "teachers_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "teacher_schools" (
    "tenant_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,

    CONSTRAINT "teacher_schools_pkey" PRIMARY KEY ("teacher_id","school_id")
);

/* CreateTable */
CREATE TABLE "teacher_subjects" (
    "tenant_id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,

    CONSTRAINT "teacher_subjects_pkey" PRIMARY KEY ("teacher_id","subject_id")
);

/* CreateIndex */
CREATE UNIQUE INDEX "schools_tenant_id_id_key" ON "schools"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "schools_tenant_id_name_key" ON "schools"("tenant_id", "name");

/* CreateIndex */
CREATE UNIQUE INDEX "academic_years_tenant_id_id_key" ON "academic_years"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "academic_years_school_id_year_key" ON "academic_years"("school_id", "year");

/* CreateIndex */
CREATE UNIQUE INDEX "terms_academic_year_id_number_key" ON "terms"("academic_year_id", "number");

/* CreateIndex */
CREATE UNIQUE INDEX "calendar_days_academic_year_id_date_key" ON "calendar_days"("academic_year_id", "date");

/* CreateIndex */
CREATE UNIQUE INDEX "courses_tenant_id_id_key" ON "courses"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "courses_tenant_id_name_key" ON "courses"("tenant_id", "name");

/* CreateIndex */
CREATE UNIQUE INDEX "grade_levels_tenant_id_id_key" ON "grade_levels"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "grade_levels_course_id_name_key" ON "grade_levels"("course_id", "name");

/* CreateIndex */
CREATE UNIQUE INDEX "subjects_tenant_id_id_key" ON "subjects"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "subjects_tenant_id_name_key" ON "subjects"("tenant_id", "name");

/* CreateIndex */
CREATE UNIQUE INDEX "curriculum_academic_year_id_grade_level_id_subject_id_key" ON "curriculum"("academic_year_id", "grade_level_id", "subject_id");

/* CreateIndex */
CREATE INDEX "students_tenant_id_school_id_name_idx" ON "students"("tenant_id", "school_id", "name");

/* CreateIndex */
CREATE UNIQUE INDEX "students_tenant_id_id_key" ON "students"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "students_tenant_id_cpf_key" ON "students"("tenant_id", "cpf");

/* CreateIndex */
CREATE UNIQUE INDEX "students_tenant_id_code_key" ON "students"("tenant_id", "code");

/* CreateIndex */
CREATE UNIQUE INDEX "guardians_tenant_id_id_key" ON "guardians"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "guardians_tenant_id_cpf_key" ON "guardians"("tenant_id", "cpf");

/* CreateIndex */
CREATE UNIQUE INDEX "teachers_tenant_id_id_key" ON "teachers"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "teachers_tenant_id_email_key" ON "teachers"("tenant_id", "email");

/* CreateIndex */
CREATE UNIQUE INDEX "invitations_tenant_id_id_key" ON "invitations"("tenant_id", "id");

/* CreateIndex */
CREATE UNIQUE INDEX "memberships_tenant_id_id_key" ON "memberships"("tenant_id", "id");

/* AddForeignKey */
ALTER TABLE "schools" ADD CONSTRAINT "schools_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "membership_schools" ADD CONSTRAINT "membership_schools_tenant_id_membership_id_fkey" FOREIGN KEY ("tenant_id", "membership_id") REFERENCES "memberships"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "membership_schools" ADD CONSTRAINT "membership_schools_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "invitation_schools" ADD CONSTRAINT "invitation_schools_tenant_id_invitation_id_fkey" FOREIGN KEY ("tenant_id", "invitation_id") REFERENCES "invitations"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "invitation_schools" ADD CONSTRAINT "invitation_schools_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "academic_years" ADD CONSTRAINT "academic_years_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "terms" ADD CONSTRAINT "terms_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "calendar_days" ADD CONSTRAINT "calendar_days_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "courses" ADD CONSTRAINT "courses_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "grade_levels" ADD CONSTRAINT "grade_levels_tenant_id_course_id_fkey" FOREIGN KEY ("tenant_id", "course_id") REFERENCES "courses"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "subjects" ADD CONSTRAINT "subjects_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "curriculum" ADD CONSTRAINT "curriculum_tenant_id_academic_year_id_fkey" FOREIGN KEY ("tenant_id", "academic_year_id") REFERENCES "academic_years"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "curriculum" ADD CONSTRAINT "curriculum_tenant_id_grade_level_id_fkey" FOREIGN KEY ("tenant_id", "grade_level_id") REFERENCES "grade_levels"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "curriculum" ADD CONSTRAINT "curriculum_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "students" ADD CONSTRAINT "students_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "students" ADD CONSTRAINT "students_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "guardians" ADD CONSTRAINT "guardians_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "student_guardians" ADD CONSTRAINT "student_guardians_tenant_id_guardian_id_fkey" FOREIGN KEY ("tenant_id", "guardian_id") REFERENCES "guardians"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teacher_schools" ADD CONSTRAINT "teacher_schools_tenant_id_teacher_id_fkey" FOREIGN KEY ("tenant_id", "teacher_id") REFERENCES "teachers"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teacher_schools" ADD CONSTRAINT "teacher_schools_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teacher_subjects" ADD CONSTRAINT "teacher_subjects_tenant_id_teacher_id_fkey" FOREIGN KEY ("tenant_id", "teacher_id") REFERENCES "teachers"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "teacher_subjects" ADD CONSTRAINT "teacher_subjects_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
