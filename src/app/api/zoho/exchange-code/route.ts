import { NextRequest, NextResponse } from "next/server";

import { exchangeAuthorizationCodeForTokens } from "@/lib/zoho-oauth";
import { saveZohoRefreshTokenToDb } from "@/lib/zoho-token-store";

/**
 * Exchange a **one-time** OAuth `authorization_code` for tokens and persist `refresh_token` in DB.
 *
 * Security: same rules as before (dev by default; prod needs flags + optional Bearer secret).
 */

function clean(raw: string | undefined): string {
  if (!raw) return "";
  let s = raw.trim();
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1).trim();
  if (
    s.length >= 2 &&
    ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s.replace(/[\r\n]+/g, "").trim();
}

function exchangeAllowed(req: NextRequest): { ok: true } | { ok: false; response: NextResponse } {
  const routeSecret = clean(process.env.ZOHO_EXCHANGE_ROUTE_SECRET);
  const prodAllowed = process.env.ZOHO_ALLOW_EXCHANGE_CODE_ROUTE === "true";

  if (process.env.NODE_ENV === "production") {
    if (!prodAllowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error:
              "This route is off in production. For one-off setup use dev (npm run dev), or set ZOHO_ALLOW_EXCHANGE_CODE_ROUTE=true and ZOHO_EXCHANGE_ROUTE_SECRET and send Authorization: Bearer <secret>.",
          },
          { status: 403 },
        ),
      };
    }
    if (!routeSecret) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Set ZOHO_EXCHANGE_ROUTE_SECRET when ZOHO_ALLOW_EXCHANGE_CODE_ROUTE is true." },
          { status: 403 },
        ),
      };
    }
  }

  if (routeSecret) {
    const auth = req.headers.get("authorization") ?? "";
    if (auth !== `Bearer ${routeSecret}`) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            error: "Send header Authorization: Bearer <ZOHO_EXCHANGE_ROUTE_SECRET>",
          },
          { status: 401 },
        ),
      };
    }
  }

  return { ok: true };
}

export async function POST(req: NextRequest) {
  const gate = exchangeAllowed(req);
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => null);
  const code = typeof body?.code === "string" ? clean(body.code) : "";
  if (!code) {
    return NextResponse.json(
      {
        error: "Provide JSON body: { \"code\": \"<authorization_code from Zoho redirect>\" }",
      },
      { status: 400 },
    );
  }

  try {
    const tokens = await exchangeAuthorizationCodeForTokens(code);
    if (tokens.refresh_token) {
      await saveZohoRefreshTokenToDb(tokens.refresh_token);
    }
    return NextResponse.json({
      ok: true,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      refresh_token_saved_to_database: Boolean(tokens.refresh_token),
      expires_in: tokens.expires_in,
      api_domain: tokens.api_domain,
      token_type: tokens.token_type,
      scope: tokens.scope,
      next_steps: [
        "Access tokens are refreshed automatically on each CRM call (no manual step).",
        "If refresh_token was missing, use GET /api/zoho/start in the browser (prompt=consent).",
      ],
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
