-- Relogs made before player saves counted them (2026-12-16). Filled once from the session logs.
CREATE TABLE "account_relogs" (
    "account_id" INTEGER NOT NULL,
    "profile" TEXT NOT NULL DEFAULT 'main',
    "relogs" INTEGER NOT NULL,

    PRIMARY KEY ("profile", "account_id")
);
