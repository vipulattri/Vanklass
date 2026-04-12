import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { buildZohoAuthorizeUrl } from "@/lib/zoho-oauth";

const STATE_COOKIE = "zoho_oauth_state";

/**
 * Starts browser OAuth with Zoho. After consent, Zoho redirects to `ZOHO_REDIRECT_URI`
 * (should be `/api/zoho/callback` — add that exact URL in Zoho API Console).
 */
export async function GET() {
  try {
    const state = crypto.randomUUID();
    const jar = await cookies();
    jar.set(STATE_COOKIE, state, {
      httpOnly: true,
      maxAge: 600,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    return NextResponse.redirect(buildZohoAuthorizeUrl(state));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
