CREATE TABLE `stage_images` (
	`id` text NOT NULL,
	`part` integer NOT NULL,
	`data` blob NOT NULL,
	PRIMARY KEY(`id`, `part`)
);
