CREATE TABLE `level_projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`level_id` integer NOT NULL,
	`title` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`completed_on` text,
	`position` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `level_projects_seeded` (
	`level_id` integer PRIMARY KEY NOT NULL
);
