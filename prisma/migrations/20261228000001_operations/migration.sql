/* CreateEnum */
CREATE TYPE "occurrence_kind" AS ENUM ('INCIDENT', 'FOLLOW_UP');

/* CreateEnum */
CREATE TYPE "request_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

/* CreateEnum */
CREATE TYPE "invoice_status" AS ENUM ('OPEN', 'PAID', 'CANCELLED');

/* AlterTable */
ALTER TABLE "lessons" ADD COLUMN     "content" TEXT;

/* AlterTable */
ALTER TABLE "students" ADD COLUMN     "nis" TEXT;

/* CreateTable */
CREATE TABLE "timetable_slots" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "weekday" INTEGER NOT NULL,
    "period" INTEGER NOT NULL,

    CONSTRAINT "timetable_slots_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "lesson_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "class_group_id" UUID NOT NULL,
    "subject_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "content" TEXT NOT NULL,

    CONSTRAINT "lesson_plans_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "occurrences" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" "occurrence_kind" NOT NULL,
    "description" TEXT NOT NULL,
    "shared_with_family" BOOLEAN NOT NULL DEFAULT false,
    "author_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "occurrences_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "class_group_id" UUID,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "author_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "announcement_reads" (
    "tenant_id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_reads_pkey" PRIMARY KEY ("announcement_id","user_id")
);

/* CreateTable */
CREATE TABLE "push_subscriptions" (
    "tenant_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("tenant_id","endpoint")
);

/* CreateTable */
CREATE TABLE "reenrollment_requests" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "status" "request_status" NOT NULL DEFAULT 'PENDING',
    "requested_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reenrollment_requests_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "fee_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "installments" INTEGER NOT NULL,
    "due_day" INTEGER NOT NULL,
    "fine_percent" DECIMAL(5,2) NOT NULL,
    "interest_percent" DECIMAL(5,2) NOT NULL,

    CONSTRAINT "fee_plans_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "contracts" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "discount_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "discount_reason" TEXT,
    "cancelled_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "number" INTEGER NOT NULL,
    "due_date" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "invoice_status" NOT NULL DEFAULT 'OPEN',
    "charge_id" TEXT,
    "paid_at" TIMESTAMPTZ,
    "paid_amount" DECIMAL(10,2),

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

/* CreateTable */
CREATE TABLE "payment_events" (
    "tenant_id" UUID NOT NULL,
    "event_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("tenant_id","event_id")
);

/* CreateIndex */
CREATE UNIQUE INDEX "timetable_slots_class_group_id_weekday_period_key" ON "timetable_slots"("class_group_id", "weekday", "period");

/* CreateIndex */
CREATE UNIQUE INDEX "lesson_plans_class_group_id_subject_id_date_key" ON "lesson_plans"("class_group_id", "subject_id", "date");

/* CreateIndex */
CREATE INDEX "occurrences_student_id_idx" ON "occurrences"("student_id");

/* CreateIndex */
CREATE INDEX "occurrences_school_id_date_idx" ON "occurrences"("school_id", "date");

/* CreateIndex */
CREATE INDEX "announcements_school_id_idx" ON "announcements"("school_id");

/* CreateIndex */
CREATE UNIQUE INDEX "announcements_tenant_id_id_key" ON "announcements"("tenant_id", "id");

/* CreateIndex */
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

/* CreateIndex */
CREATE UNIQUE INDEX "reenrollment_requests_student_id_year_key" ON "reenrollment_requests"("student_id", "year");

/* CreateIndex */
CREATE UNIQUE INDEX "fee_plans_tenant_id_id_key" ON "fee_plans"("tenant_id", "id");

/* CreateIndex */
CREATE INDEX "contracts_student_id_idx" ON "contracts"("student_id");

/* CreateIndex */
CREATE UNIQUE INDEX "contracts_tenant_id_id_key" ON "contracts"("tenant_id", "id");

/* CreateIndex */
CREATE INDEX "invoices_status_due_date_idx" ON "invoices"("status", "due_date");

/* CreateIndex */
CREATE UNIQUE INDEX "invoices_contract_id_number_key" ON "invoices"("contract_id", "number");

/* AddForeignKey */
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "timetable_slots" ADD CONSTRAINT "timetable_slots_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "lesson_plans" ADD CONSTRAINT "lesson_plans_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "lesson_plans" ADD CONSTRAINT "lesson_plans_tenant_id_subject_id_fkey" FOREIGN KEY ("tenant_id", "subject_id") REFERENCES "subjects"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "occurrences" ADD CONSTRAINT "occurrences_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_tenant_id_class_group_id_fkey" FOREIGN KEY ("tenant_id", "class_group_id") REFERENCES "class_groups"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "announcement_reads" ADD CONSTRAINT "announcement_reads_tenant_id_announcement_id_fkey" FOREIGN KEY ("tenant_id", "announcement_id") REFERENCES "announcements"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "reenrollment_requests" ADD CONSTRAINT "reenrollment_requests_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "fee_plans" ADD CONSTRAINT "fee_plans_tenant_id_school_id_fkey" FOREIGN KEY ("tenant_id", "school_id") REFERENCES "schools"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_tenant_id_student_id_fkey" FOREIGN KEY ("tenant_id", "student_id") REFERENCES "students"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_tenant_id_plan_id_fkey" FOREIGN KEY ("tenant_id", "plan_id") REFERENCES "fee_plans"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* AddForeignKey */
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_tenant_id_contract_id_fkey" FOREIGN KEY ("tenant_id", "contract_id") REFERENCES "contracts"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

/* Fatura paga não é apagada. */
REVOKE DELETE ON "invoices", "payment_events" FROM persch_app;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'timetable_slots', 'lesson_plans', 'occurrences', 'announcements', 'announcement_reads',
    'push_subscriptions', 'reenrollment_requests', 'fee_plans', 'contracts', 'invoices',
    'payment_events'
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
