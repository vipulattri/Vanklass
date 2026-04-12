import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import {
  createZohoLeadFromWaitlist,
  isZohoConfiguredAsync,
} from "@/lib/zoho-crm";

function isDatabaseUnreachable(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // P1001 = cannot reach database server; adapter may also use ECONNREFUSED
    return err.code === "P1001" || err.code === "ECONNREFUSED";
  }
  if (err && typeof err === "object") {
    const rec = err as Record<string, unknown>;
    if (rec.code === "ECONNREFUSED") return true;
    const cause = rec.cause as Record<string, unknown> | undefined;
    if (cause?.code === "ECONNREFUSED") return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const email = body?.email?.trim();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  const first_name = typeof body.first_name === "string" ? body.first_name : "";
  const last_name = typeof body.last_name === "string" ? body.last_name : undefined;
  const origin_language =
    typeof body.origin_language === "string" ? body.origin_language : undefined;
  const english_level = typeof body.english_level === "string" ? body.english_level : undefined;
  const phone = typeof body.phone === "string" ? body.phone : undefined;
  const country = typeof body.country === "string" ? body.country : undefined;

  const leadInput = {
    first_name,
    last_name,
    email,
    country,
    english_level,
    native_language: origin_language,
    phone,
  };

  // 1) Zoho CRM first (when configured). On failure, do not write to the database.
  if (await isZohoConfiguredAsync()) {
    try {
      await createZohoLeadFromWaitlist(leadInput);
    } catch (err: unknown) {
      console.error("[waitlist] CRM error:", err);
      const msg = err instanceof Error ? err.message : "";
      const invalidCode = msg.includes("invalid_code");
      return NextResponse.json(
        {
          error: invalidCode
            ? "Zoho OAuth invalid_code: use refresh_token from the token API response (not browser code or access_token); set ZOHO_ACCOUNTS_BASE_URL for your region; optionally ZOHO_REDIRECT_URI matching Zoho Console. See server log for details."
            : "Failed to create lead in CRM. Check Zoho credentials and server logs.",
        },
        { status: 502 },
      );
    }
  } else {
    console.warn(
      "[waitlist] Zoho not configured (client id + secret + refresh in env or DB via /api/zoho/start, or ZOHO_ACCESS_TOKEN) — saving to database only",
    );
  }

  try {
    await db.prelaunchLead.create({
      data: {
        email,
        first_name,
        last_name: last_name ?? undefined,
        origin_language: origin_language ?? undefined,
        english_level: english_level ?? undefined,
        phone: phone ?? undefined,
        country: country ?? undefined,
      },
    });
  } catch (err: unknown) {
    console.error("[waitlist] db error:", err);
    if (isDatabaseUnreachable(err)) {
      return NextResponse.json(
        {
          error:
            "Database is not reachable. Start Docker Desktop, run `npm run db:up` in this project, wait until Postgres is healthy, then `npx prisma migrate deploy`. On Windows, use `127.0.0.1` (not `localhost`) in DATABASE_URL if you still see ECONNREFUSED.",
        },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
