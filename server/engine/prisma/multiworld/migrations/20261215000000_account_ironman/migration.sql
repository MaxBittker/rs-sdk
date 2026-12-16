-- CreateTable
CREATE TABLE `account_ironman` (
    `account_id` INTEGER NOT NULL,
    `profile` VARCHAR(191) NOT NULL DEFAULT 'main',
    `ironman` INTEGER NOT NULL DEFAULT 0,
    `disqualified_reason` VARCHAR(191) NOT NULL DEFAULT 'none',
    `pvp_xp` INTEGER NOT NULL DEFAULT 0,
    `shop_advantage_gp` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `account_ironman_eligible`(`profile`, `ironman`, `account_id`),
    PRIMARY KEY (`profile`, `account_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
