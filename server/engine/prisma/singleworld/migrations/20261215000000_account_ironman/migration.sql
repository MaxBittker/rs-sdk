-- CreateTable
CREATE TABLE "account_ironman" (
    "account_id" INTEGER NOT NULL,
    "profile" TEXT NOT NULL DEFAULT 'main',
    "ironman" INTEGER NOT NULL DEFAULT 0,
    "disqualified_reason" TEXT NOT NULL DEFAULT 'none',
    "pvp_xp" INTEGER NOT NULL DEFAULT 0,
    "shop_advantage_gp" INTEGER NOT NULL DEFAULT 0,
    "updated_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("profile", "account_id")
);

-- CreateIndex
CREATE INDEX "account_ironman_eligible" ON "account_ironman"("profile", "ironman", "account_id");
