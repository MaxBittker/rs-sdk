-- Relogs made before player saves counted them (2026-12-16). Filled once from the session logs.
CREATE TABLE `account_relogs` (
    `account_id` INTEGER NOT NULL,
    `profile` VARCHAR(191) NOT NULL DEFAULT 'main',
    `relogs` INTEGER NOT NULL,

    PRIMARY KEY (`profile`, `account_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
