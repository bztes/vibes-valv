CREATE TABLE `credential` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`key` text NOT NULL,
	`data` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`last_used_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `credential_user_type` ON `credential` (`user_id`,`type`);--> statement-breakpoint
CREATE UNIQUE INDEX `credential_type_key` ON `credential` (`type`,`key`);--> statement-breakpoint
CREATE TABLE `login_token` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`next` text DEFAULT '/' NOT NULL,
	`expires_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `login_token_user` ON `login_token` (`user_id`);--> statement-breakpoint
ALTER TABLE `session` ADD `verified_at` integer;--> statement-breakpoint
ALTER TABLE `user` DROP COLUMN `password_hash`;--> statement-breakpoint
-- the SMTP settings become one value (null = none: sign-in links go to the server log)
INSERT INTO `setting` (`key`, `value`)
SELECT 'smtp', json_object(
	'host', json_extract(h.`value`, '$'),
	'port', coalesce((SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'smtpPort'), 587),
	'secure', json(CASE WHEN (SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'smtpSecure') THEN 'true' ELSE 'false' END),
	'username', coalesce((SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'smtpUser'), ''),
	'password', coalesce((SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'smtpPassword'), ''),
	'from', coalesce(
		nullif((SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'smtpFrom'), ''),
		(SELECT json_extract(`value`, '$') FROM `setting` WHERE `key` = 'smtpUser'),
		''
	)
)
FROM `setting` h WHERE h.`key` = 'smtpHost' AND json_extract(h.`value`, '$') != '';--> statement-breakpoint
-- the public URL is the ORIGIN environment variable now
DELETE FROM `setting` WHERE `key` IN ('smtpHost', 'smtpPort', 'smtpSecure', 'smtpUser', 'smtpPassword', 'smtpFrom', 'publicUrl');
