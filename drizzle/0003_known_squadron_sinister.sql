CREATE TABLE `alertNotifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`alertId` int NOT NULL,
	`opportunityId` int NOT NULL,
	`alertName` varchar(120) NOT NULL,
	`matchScore` int NOT NULL DEFAULT 0,
	`isRead` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `alertNotifications_id` PRIMARY KEY(`id`),
	CONSTRAINT `alert_notifications_user_alert_opp_uniq` UNIQUE(`userId`,`alertId`,`opportunityId`)
);
--> statement-breakpoint
ALTER TABLE `alertNotifications` ADD CONSTRAINT `alertNotifications_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `alertNotifications` ADD CONSTRAINT `alertNotifications_alertId_jobAlerts_id_fk` FOREIGN KEY (`alertId`) REFERENCES `jobAlerts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `alertNotifications` ADD CONSTRAINT `alertNotifications_opportunityId_opportunities_id_fk` FOREIGN KEY (`opportunityId`) REFERENCES `opportunities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `alert_notifications_user_read_idx` ON `alertNotifications` (`userId`,`isRead`);