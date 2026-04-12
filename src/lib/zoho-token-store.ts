import { db } from "@/lib/db";

const SINGLETON_ID = 1;

export async function loadZohoRefreshTokenFromDb(): Promise<string | null> {
  try {
    const row = await db.zohoIntegration.findUnique({ where: { id: SINGLETON_ID } });
    const t = row?.refresh_token?.trim();
    return t || null;
  } catch (e) {
    console.warn(
      "[zoho] zoho_integration table unavailable — run: npx prisma migrate deploy",
      e,
    );
    return null;
  }
}

export async function saveZohoRefreshTokenToDb(refreshToken: string): Promise<void> {
  const rt = refreshToken.trim();
  if (!rt) return;
  await db.zohoIntegration.upsert({
    where: { id: SINGLETON_ID },
    create: { id: SINGLETON_ID, refresh_token: rt },
    update: { refresh_token: rt },
  });
}
