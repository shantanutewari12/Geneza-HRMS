CREATE TYPE "public"."correction_status" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."punch_kind" AS ENUM('IN', 'OUT');--> statement-breakpoint
CREATE TYPE "public"."punch_review_reason" AS ENUM('CLOCK_SKEW', 'FUTURE_DEVICE_TIME', 'OFFLINE_DELAY');--> statement-breakpoint
CREATE TYPE "public"."punch_source" AS ENUM('WEB', 'OFFLINE_SYNC', 'CORRECTION');--> statement-breakpoint
CREATE TABLE "attendance_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"work_date" date NOT NULL,
	"clock_in" timestamp with time zone NOT NULL,
	"clock_out" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"status" "correction_status" DEFAULT 'PENDING' NOT NULL,
	"requested_by_user_id" uuid,
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"review_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_corrections_clock_order" CHECK ("attendance_corrections"."clock_out" > "attendance_corrections"."clock_in")
);
--> statement-breakpoint
CREATE TABLE "attendance_punches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"kind" "punch_kind" NOT NULL,
	"punched_at" timestamp with time zone NOT NULL,
	"server_received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"device_time" timestamp with time zone,
	"work_date" date NOT NULL,
	"source" "punch_source" DEFAULT 'WEB' NOT NULL,
	"idempotency_key" text NOT NULL,
	"needs_review" boolean DEFAULT false NOT NULL,
	"review_reason" "punch_review_reason",
	"reviewed_by_user_id" uuid,
	"reviewed_at" timestamp with time zone,
	"correction_id" uuid,
	"voided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_punches_employee_idempotency_unique" UNIQUE("employee_id","idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "holidays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" date NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_reviewed_by_user_id_users_id_fk" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_correction_id_attendance_corrections_id_fk" FOREIGN KEY ("correction_id") REFERENCES "public"."attendance_corrections"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_corrections_one_pending_per_day" ON "attendance_corrections" USING btree ("employee_id","work_date") WHERE "attendance_corrections"."status" = 'PENDING';--> statement-breakpoint
CREATE INDEX "attendance_corrections_employee_idx" ON "attendance_corrections" USING btree ("employee_id","work_date");--> statement-breakpoint
CREATE INDEX "attendance_corrections_status_idx" ON "attendance_corrections" USING btree ("status");--> statement-breakpoint
CREATE INDEX "attendance_punches_employee_day_idx" ON "attendance_punches" USING btree ("employee_id","work_date");--> statement-breakpoint
CREATE INDEX "attendance_punches_employee_time_idx" ON "attendance_punches" USING btree ("employee_id","punched_at");--> statement-breakpoint
CREATE INDEX "attendance_punches_work_date_idx" ON "attendance_punches" USING btree ("work_date");--> statement-breakpoint
CREATE INDEX "attendance_punches_needs_review_idx" ON "attendance_punches" USING btree ("needs_review") WHERE "attendance_punches"."needs_review" and "attendance_punches"."reviewed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "holidays_date_unique" ON "holidays" USING btree ("date");