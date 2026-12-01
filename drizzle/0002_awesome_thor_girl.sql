CREATE TABLE `scheduledSyncConfigs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`taskUid` varchar(128) NOT NULL,
	`name` varchar(120) NOT NULL,
	`cronExpression` varchar(64) NOT NULL,
	`isEnabled` boolean NOT NULL DEFAULT true,
	`lastRunAt` timestamp,
	`lastStatus` varchar(32),
	`lastSummary` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `scheduledSyncConfigs_id` PRIMARY KEY(`id`),
	CONSTRAINT `scheduledSyncConfigs_taskUid_unique` UNIQUE(`taskUid`)
);
