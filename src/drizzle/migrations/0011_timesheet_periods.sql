DROP TABLE "timesheet_entries";--> statement-breakpoint
DROP TABLE "timesheets";--> statement-breakpoint
DROP TABLE "projects";--> statement-breakpoint
CREATE TYPE "public"."timesheet_period_status" AS ENUM('OPEN', 'CLOSED');--> statement-breakpoint
CREATE TABLE "timesheet_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"label" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"status" "timesheet_period_status" DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timesheet_periods_dates_unique" UNIQUE("start_date","end_date"),
	CONSTRAINT "timesheet_periods_end_after_start" CHECK ("timesheet_periods"."end_date" >= "timesheet_periods"."start_date")
);
--> statement-breakpoint
CREATE TABLE "timesheet_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timesheets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"status" "timesheet_status" DEFAULT 'DRAFT' NOT NULL,
	"submitted_at" timestamp with time zone,
	"total_minutes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timesheets_employee_period_unique" UNIQUE("employee_id","period_id"),
	CONSTRAINT "timesheets_total_minutes_not_negative" CHECK ("timesheets"."total_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "timesheet_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"timesheet_id" uuid NOT NULL,
	"actual_date" date NOT NULL,
	"group_id" uuid,
	"invoicable" boolean DEFAULT false NOT NULL,
	"item_val" text,
	"from_time" text NOT NULL,
	"to_time" text NOT NULL,
	"work_minutes" integer NOT NULL,
	"remarks" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "timesheet_entries_work_minutes_positive" CHECK ("timesheet_entries"."work_minutes" > 0),
	CONSTRAINT "timesheet_entries_from_time_format" CHECK ("timesheet_entries"."from_time" ~ '^\d{2}:\d{2}$'),
	CONSTRAINT "timesheet_entries_to_time_format" CHECK ("timesheet_entries"."to_time" ~ '^\d{2}:\d{2}$')
);
--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "timesheets" ADD CONSTRAINT "timesheets_period_id_timesheet_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."timesheet_periods"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "timesheet_entries" ADD CONSTRAINT "timesheet_entries_timesheet_id_timesheets_id_fk" FOREIGN KEY ("timesheet_id") REFERENCES "public"."timesheets"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "timesheet_entries" ADD CONSTRAINT "timesheet_entries_group_id_timesheet_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."timesheet_groups"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "timesheet_periods_status_idx" ON "timesheet_periods" USING btree ("status");--> statement-breakpoint
CREATE INDEX "timesheet_groups_active_idx" ON "timesheet_groups" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "timesheets_employee_idx" ON "timesheets" USING btree ("employee_id","period_id");--> statement-breakpoint
CREATE INDEX "timesheets_status_idx" ON "timesheets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "timesheet_entries_timesheet_idx" ON "timesheet_entries" USING btree ("timesheet_id");--> statement-breakpoint
CREATE INDEX "timesheet_entries_actual_date_idx" ON "timesheet_entries" USING btree ("actual_date");
