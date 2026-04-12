-- Zoho OAuth refresh token storage (singleton id = 1)
CREATE TABLE "zoho_integration" (
    "id" INTEGER NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "zoho_integration_pkey" PRIMARY KEY ("id")
);
