CREATE TABLE `activity_days` (
	`day` text PRIMARY KEY NOT NULL,
	`completions` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE `topics` ADD `estimated_hours` integer DEFAULT 0 NOT NULL;