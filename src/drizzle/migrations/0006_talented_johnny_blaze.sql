CREATE TYPE "public"."location_status" AS ENUM('SHARED', 'DENIED', 'UNAVAILABLE');--> statement-breakpoint
ALTER TYPE "public"."punch_review_reason" ADD VALUE 'NO_LOCATION';--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD COLUMN "location_accuracy_m" double precision;--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD COLUMN "location_status" "location_status";--> statement-breakpoint
ALTER TABLE "attendance_punches" ADD CONSTRAINT "attendance_punches_location_valid" CHECK (("attendance_punches"."location_status" is distinct from 'SHARED' and "attendance_punches"."latitude" is null and "attendance_punches"."longitude" is null) or ("attendance_punches"."location_status" = 'SHARED' and "attendance_punches"."latitude" between -90 and 90 and "attendance_punches"."longitude" between -180 and 180));