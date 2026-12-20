CREATE TABLE `audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`operation` text NOT NULL,
	`ref` text NOT NULL,
	`detail` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `awards` (
	`rid` text NOT NULL,
	`rule` text NOT NULL,
	`seq` integer NOT NULL,
	`item` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`rid`, `rule`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`oid` text NOT NULL,
	`rid` text NOT NULL,
	`seq` integer NOT NULL,
	`kind` text NOT NULL,
	`sku` text NOT NULL,
	`grade` text NOT NULL,
	`rank` integer NOT NULL,
	`product` text NOT NULL,
	`cost` integer,
	`status` text NOT NULL,
	`action` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_items` ON `items` (`uid`,`status`,`rank`,`created`);--> statement-breakpoint
CREATE INDEX `ix_oid` ON `items` (`oid`);--> statement-breakpoint
CREATE UNIQUE INDEX `ix_draw` ON `items` (`rid`,`seq`,`kind`);--> statement-breakpoint
CREATE TABLE `ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`ref` text NOT NULL,
	`lot` text NOT NULL,
	`source` text NOT NULL,
	`delta` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_money` ON `ledger` (`uid`,`created`);--> statement-breakpoint
CREATE INDEX `ix_ref` ON `ledger` (`ref`);--> statement-breakpoint
CREATE TABLE `limits` (
	`id` text PRIMARY KEY NOT NULL,
	`hits` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lots` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`source` text NOT NULL,
	`balance` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_lots` ON `lots` (`uid`,`balance`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`amount` integer NOT NULL,
	`unit` text NOT NULL,
	`count` integer NOT NULL,
	`status` text NOT NULL,
	`detail` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_orders` ON `orders` (`uid`,`created`);--> statement-breakpoint
CREATE TABLE `payments` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`amount` integer NOT NULL,
	`provider` text NOT NULL,
	`status` text NOT NULL,
	`pkey` text,
	`updated` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payments_pkey_unique` ON `payments` (`pkey`);--> statement-breakpoint
CREATE TABLE `simulator` (
	`id` text PRIMARY KEY NOT NULL,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`pkey` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `refunds` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`amount` integer NOT NULL,
	`status` text NOT NULL,
	`reason` text NOT NULL,
	`note` text NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_claim` ON `refunds` (`ref`,`status`);--> statement-breakpoint
CREATE TABLE `requests` (
	`uid` text NOT NULL,
	`key` text NOT NULL,
	`fingerprint` text NOT NULL,
	`response` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`uid`, `key`)
);
--> statement-breakpoint
CREATE TABLE `rounds` (
	`id` text PRIMARY KEY NOT NULL,
	`pack` text NOT NULL,
	`name` text NOT NULL,
	`plan` text NOT NULL,
	`state` text NOT NULL,
	`visible` integer NOT NULL,
	`status` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`hash` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` text PRIMARY KEY NOT NULL,
	`rev` integer NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` text PRIMARY KEY NOT NULL,
	`uid` text NOT NULL,
	`address` text NOT NULL,
	`carrier` text NOT NULL,
	`tracking` text NOT NULL,
	`status` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`login` text NOT NULL,
	`digest` text NOT NULL,
	`consent` text NOT NULL,
	`address` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_login_unique` ON `users` (`login`);