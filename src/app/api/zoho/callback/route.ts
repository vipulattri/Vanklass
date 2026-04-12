import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";

import { exchangeAuthorizationCodeForTokens } from "@/lib/zoho-oauth";
import { saveZohoRefreshTokenToDb } from "@/lib/zoho-token-store";

const STATE_COOKIE = "zoho_oauth_state";

function successRedirect(req: NextRequest): NextResponse {
  const path = process.env.ZOHO_OAUTH_SUCCESS_PATH?.trim() || "/en";
  const pathname = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(pathname, req.nextUrl.origin);
  url.searchParams.set("zoho", "connected");
  return NextResponse.redirect(url);
}

function errorRedirect(req: NextRequest, reason: string): NextResponse {
  const path = process.env.ZOHO_OAUTH_SUCCESS_PATH?.trim() || "/en";
  const pathname = path.startsWith("/") ? path : `/${path}`;
  const url = new URL(pathname, req.nextUrl.origin);
  url.searchParams.set("zoho", "error");
  url.searchParams.set("reason", reason.slice(0, 500));
  return NextResponse.redirect(url);
}

/**
 * Zoho redirects here with `?code=...&state=...`. Exchanges the code, stores refresh_token in DB.
 * Access tokens are then obtained automatically by `zoho-crm.ts` (refresh grant).
 */
export async function GET(req: NextRequest) {
  const jar = await cookies();
  const sp = req.nextUrl.searchParams;

  const oauthErr = sp.get("error");
  if (oauthErr) {
    jar.delete(STATE_COOKIE);
    return errorRedirect(req, oauthErr);
  }

  const code = sp.get("code");
  const state = sp.get("state");
  const expected = jar.get(STATE_COOKIE)?.value;
  jar.delete(STATE_COOKIE);

  if (!code || !state || !expected || state !== expected) {
    return errorRedirect(req, "invalid_oauth_state");
  }

  try {
    const tokens = await exchangeAuthorizationCodeForTokens(code);
    if (!tokens.refresh_token) {
      return errorRedirect(req, "no_refresh_token_reauthorize_with_consent");
    }
    await saveZohoRefreshTokenToDb(tokens.refresh_token);
    return successRedirect(req);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "exchange_failed";
    return errorRedirect(req, msg);
  }
}
