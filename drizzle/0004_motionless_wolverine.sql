CREATE TABLE `roadmap_seeded` (
	`topic_name` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
ALTER TABLE `profiles` ADD `linkedin` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `roadmap_items` ADD `completed_on` text;--> statement-breakpoint
ALTER TABLE `tasks` ADD `completed_on` text;