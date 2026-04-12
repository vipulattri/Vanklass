/**
 * Zoho OAuth: authorization_code exchange (one-time code → tokens).
 */

export interface ZohoAuthorizationTokenResult {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  api_domain?: string;
  token_type?: string;
  scope?: string;
}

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
  s = s.replace(/[\r\n]+/g, "").trim();
  s = s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, "").trim();
  return s;
}

function accountsBase(): string {
  const r = clean(process.env.ZOHO_ACCOUNTS_BASE_URL);
  return r ? r.replace(/\/$/, "") : "https://accounts.zoho.com";
}

/**
 * Callback URL registered in Zoho + sent on token calls.
 * Prefer `ZOHO_REDIRECT_URI`; otherwise derive from app URL so refresh matches Postman when `.env` omits it.
 */
export function resolveZohoRedirectUri(): string {
  const explicit = clean(process.env.ZOHO_REDIRECT_URI);
  if (explicit) return explicit;

  const origin =
    clean(process.env.ZOHO_APP_ORIGIN) || clean(process.env.NEXT_PUBLIC_APP_URL);
  if (origin) {
    return `${origin.replace(/\/$/, "")}/api/zoho/callback`;
  }

  const vercel = clean(process.env.VERCEL_URL);
  if (vercel) {
    const host = vercel.replace(/^https?:\/\//, "");
    return `https://${host}/api/zoho/callback`;
  }

  if (process.env.NODE_ENV === "development") {
    const port = clean(process.env.PORT) || "57837";
    return `http://localhost:${port}/api/zoho/callback`;
  }

  return "";
}

export function getZohoRedirectUri(): string {
  return resolveZohoRedirectUri();
}

export async function exchangeAuthorizationCodeForTokens(
  code: string,
): Promise<ZohoAuthorizationTokenResult> {
  const clientId = clean(process.env.ZOHO_CLIENT_ID);
  const clientSecret = clean(process.env.ZOHO_CLIENT_SECRET);
  const redirectUri = getZohoRedirectUri();

  if (!clientId || !clientSecret || !redirectUri) {
    throw new Error(
      "Zoho OAuth: set ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, and ZOHO_REDIRECT_URI (must match Zoho API Console).",
    );
  }

  const tokenUrl = `${accountsBase()}/oauth/v2/token`;
  const params = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    code: clean(code),
  });

  const res = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  const text = await res.text();
  const t = text.trim();
  if (t.startsWith("<") || t.startsWith("<!")) {
    throw new Error(
      `[zoho] token URL returned HTML (HTTP ${res.status}) instead of JSON for authorization_code exchange.`,
    );
  }
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(t) as Record<string, unknown>;
  } catch {
    throw new Error(`[zoho] token response not JSON (HTTP ${res.status}): ${t.slice(0, 300)}`);
  }

  if (!res.ok || json.error) {
    throw new Error(
      `[zoho] authorization_code exchange failed: ${String(json.error ?? res.status)} ${JSON.stringify(json)}`,
    );
  }

  const access_token = json.access_token;
  if (typeof access_token !== "string" || !access_token) {
    throw new Error(`[zoho] token response missing access_token: ${JSON.stringify(json)}`);
  }

  return {
    access_token,
    refresh_token: typeof json.refresh_token === "string" ? json.refresh_token : undefined,
    expires_in: typeof json.expires_in === "number" ? json.expires_in : undefined,
    api_domain: typeof json.api_domain === "string" ? json.api_domain : undefined,
    token_type: typeof json.token_type === "string" ? json.token_type : undefined,
    scope: typeof json.scope === "string" ? json.scope : undefined,
  };
}

export function buildZohoAuthorizeUrl(state: string): string {
  const clientId = clean(process.env.ZOHO_CLIENT_ID);
  const redirectUri = getZohoRedirectUri();
  if (!clientId || !redirectUri) {
    throw new Error("Zoho OAuth: set ZOHO_CLIENT_ID and ZOHO_REDIRECT_URI before starting OAuth.");
  }

  const scope = clean(process.env.ZOHO_OAUTH_SCOPE) || "ZohoCRM.modules.ALL";
  const u = new URL(`${accountsBase()}/oauth/v2/auth`);
  u.searchParams.set("scope", scope);
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent");
  u.searchParams.set("state", state);
  return u.toString();
}
