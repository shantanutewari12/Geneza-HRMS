CREATE TYPE "public"."payroll_period_status" AS ENUM('OPEN', 'CLOSED');--> statement-breakpoint
CREATE TYPE "public"."payslip_status" AS ENUM('DRAFT', 'PUBLISHED');--> statement-breakpoint
CREATE TABLE "payroll_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"year" integer NOT NULL,
	"month" integer NOT NULL,
	"label" text NOT NULL,
	"status" "payroll_period_status" DEFAULT 'OPEN' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payroll_periods_year_month_unique" UNIQUE("year","month"),
	CONSTRAINT "payroll_periods_month_range" CHECK ("payroll_periods"."month" >= 1 and "payroll_periods"."month" <= 12),
	CONSTRAINT "payroll_periods_year_range" CHECK ("payroll_periods"."year" >= 2000 and "payroll_periods"."year" <= 2100)
);
--> statement-breakpoint
CREATE TABLE "payslips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"status" "payslip_status" DEFAULT 'DRAFT' NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"gross" numeric(12, 2) NOT NULL,
	"net" numeric(12, 2) NOT NULL,
	"basic" numeric(12, 2) NOT NULL,
	"hra" numeric(12, 2) NOT NULL,
	"allowances" numeric(12, 2) NOT NULL,
	"deductions" numeric(12, 2) NOT NULL,
	"bonus" numeric(12, 2) DEFAULT '0' NOT NULL,
	"ex_gratia" numeric(12, 2) DEFAULT '0' NOT NULL,
	"notes" text,
	"file_key" text NOT NULL,
	"file_name" text NOT NULL,
	"file_size" integer NOT NULL,
	"content_type" text DEFAULT 'application/pdf' NOT NULL,
	"uploaded_by_user_id" uuid NOT NULL,
	"published_at" timestamp with time zone,
	"published_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payslips_employee_period_unique" UNIQUE("employee_id","period_id"),
	CONSTRAINT "payslips_file_size_positive" CHECK ("payslips"."file_size" > 0),
	CONSTRAINT "payslips_amounts_non_negative" CHECK ("payslips"."gross" >= 0 and "payslips"."net" >= 0 and "payslips"."basic" >= 0 and "payslips"."hra" >= 0
            and "payslips"."allowances" >= 0 and "payslips"."deductions" >= 0 and "payslips"."bonus" >= 0
            and "payslips"."ex_gratia" >= 0)
);
--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_period_id_payroll_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."payroll_periods"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_uploaded_by_user_id_users_id_fk" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "payslips" ADD CONSTRAINT "payslips_published_by_user_id_users_id_fk" FOREIGN KEY ("published_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "payroll_periods_status_idx" ON "payroll_periods" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payroll_periods_year_month_idx" ON "payroll_periods" USING btree ("year","month");--> statement-breakpoint
CREATE INDEX "payslips_employee_idx" ON "payslips" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "payslips_period_idx" ON "payslips" USING btree ("period_id");--> statement-breakpoint
CREATE INDEX "payslips_status_idx" ON "payslips" USING btree ("status");
