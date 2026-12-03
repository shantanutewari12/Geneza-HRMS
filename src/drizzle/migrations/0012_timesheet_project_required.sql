-- Project (group_id) is required on every timesheet entry.
DELETE FROM "timesheet_entries" WHERE "group_id" IS NULL;--> statement-breakpoint
ALTER TABLE "timesheet_entries" DROP CONSTRAINT IF EXISTS "timesheet_entries_group_id_timesheet_groups_id_fk";--> statement-breakpoint
ALTER TABLE "timesheet_entries" ALTER COLUMN "group_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "timesheet_entries" ADD CONSTRAINT "timesheet_entries_group_id_timesheet_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."timesheet_groups"("id") ON DELETE restrict ON UPDATE cascade;
