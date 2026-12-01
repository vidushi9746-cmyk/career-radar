CREATE TABLE `applications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`opportunityId` int NOT NULL,
	`stage` enum('saved','applied','oa','interviewing','offer','rejected') NOT NULL DEFAULT 'saved',
	`notes` text,
	`nextStep` varchar(255),
	`appliedAt` timestamp,
	`customDeadlineAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `applications_id` PRIMARY KEY(`id`),
	CONSTRAINT `uniq_user_opportunity` UNIQUE(`userId`,`opportunityId`)
);
--> statement-breakpoint
CREATE TABLE `candidateProfiles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`headline` varchar(180),
	`university` varchar(180),
	`graduationYear` int,
	`skillsJson` text NOT NULL,
	`targetRolesJson` text NOT NULL,
	`preferredRoleTypesJson` text NOT NULL,
	`preferredWorkModesJson` text NOT NULL,
	`preferredLocation` varchar(120),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `candidateProfiles_id` PRIMARY KEY(`id`),
	CONSTRAINT `candidateProfiles_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
CREATE TABLE `jobAlerts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`keywords` varchar(255) NOT NULL DEFAULT '',
	`roleType` varchar(32) NOT NULL DEFAULT 'all',
	`category` varchar(80) NOT NULL DEFAULT 'all',
	`workMode` varchar(32) NOT NULL DEFAULT 'all',
	`experienceLevel` varchar(32) NOT NULL DEFAULT 'all',
	`skillsJson` text NOT NULL,
	`minMatchScore` int NOT NULL DEFAULT 0,
	`isActive` boolean NOT NULL DEFAULT true,
	`lastCheckedAt` timestamp NOT NULL DEFAULT (now()),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `jobAlerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `opportunities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`externalKey` varchar(255) NOT NULL,
	`title` varchar(255) NOT NULL,
	`company` varchar(160) NOT NULL,
	`companyLogo` text,
	`companyDomain` varchar(160),
	`roleType` enum('internship','full_time','part_time','contract') NOT NULL DEFAULT 'internship',
	`category` varchar(80) NOT NULL,
	`workMode` enum('remote','hybrid','onsite') NOT NULL DEFAULT 'remote',
	`experienceLevel` enum('student','entry','mid','senior') NOT NULL DEFAULT 'entry',
	`location` varchar(160) NOT NULL,
	`compensationText` varchar(120),
	`stipendMonthlyMin` int,
	`stipendMonthlyMax` int,
	`skillsJson` text NOT NULL,
	`summary` text NOT NULL,
	`description` text NOT NULL,
	`applyUrl` text NOT NULL,
	`source` varchar(64) NOT NULL DEFAULT 'curated',
	`postedAt` timestamp NOT NULL DEFAULT (now()),
	`deadlineAt` timestamp,
	`isFeatured` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `opportunities_id` PRIMARY KEY(`id`),
	CONSTRAINT `opportunities_externalKey_unique` UNIQUE(`externalKey`)
);
--> statement-breakpoint
CREATE TABLE `syncLogs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`source` varchar(64) NOT NULL,
	`status` enum('success','partial','failed') NOT NULL,
	`fetchedCount` int NOT NULL DEFAULT 0,
	`insertedCount` int NOT NULL DEFAULT 0,
	`dedupedCount` int NOT NULL DEFAULT 0,
	`message` text,
	`syncedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `syncLogs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `applications` ADD CONSTRAINT `applications_opportunityId_opportunities_id_fk` FOREIGN KEY (`opportunityId`) REFERENCES `opportunities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `candidateProfiles` ADD CONSTRAINT `candidateProfiles_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `jobAlerts` ADD CONSTRAINT `jobAlerts_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `idx_applications_user_stage` ON `applications` (`userId`,`stage`);--> statement-breakpoint
CREATE INDEX `idx_job_alerts_user` ON `jobAlerts` (`userId`);--> statement-breakpoint
CREATE INDEX `idx_opportunities_role_type` ON `opportunities` (`roleType`);--> statement-breakpoint
CREATE INDEX `idx_opportunities_work_mode` ON `opportunities` (`workMode`);--> statement-breakpoint
CREATE INDEX `idx_opportunities_category` ON `opportunities` (`category`);--> statement-breakpoint
CREATE INDEX `idx_opportunities_posted_at` ON `opportunities` (`postedAt`);