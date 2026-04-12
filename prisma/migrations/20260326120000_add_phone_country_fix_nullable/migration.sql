-- Add missing columns
ALTER TABLE "prelaunch_leads" ADD COLUMN IF NOT EXISTS "phone" TEXT;
ALTER TABLE "prelaunch_leads" ADD COLUMN IF NOT EXISTS "country" TEXT;

-- Make previously required columns optional
ALTER TABLE "prelaunch_leads" ALTER COLUMN "last_name" DROP NOT NULL;
ALTER TABLE "prelaunch_leads" ALTER COLUMN "origin_language" DROP NOT NULL;
ALTER TABLE "prelaunch_leads" ALTER COLUMN "english_level" DROP NOT NULL;
