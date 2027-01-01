CREATE TYPE "public"."path_topic_status" AS ENUM('not_started', 'studying', 'mastered');--> statement-breakpoint
CREATE TABLE "path_topic_progress" (
	"topic_id" text PRIMARY KEY NOT NULL,
	"status" "path_topic_status" DEFAULT 'not_started' NOT NULL,
	"checked_items" text[] DEFAULT '{}'::text[] NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
