/**
 * Zoho CRM Leads integration (REST + bearer token).
 *
 * Zoho’s CRM API always needs an **access token** in `Authorization: Zoho-oauthtoken …`.
 * Client ID + secret alone are not enough to call the API.
 *
 * **Option A — refresh token (recommended; access token rotates automatically)**  
 * Set `ZOHO_CLIENT_ID` + `ZOHO_CLIENT_SECRET` + refresh token from **`ZOHO_REFRESH_TOKEN` env**
 * **or** from the database after you open `GET /api/zoho/start` once. Access tokens expire
 * (~1 hour); this module requests a new one from Zoho before each expiry window and on 401.
 * The refresh token is long‑lived until you revoke it in Zoho — there is no literal “never
 * expire” for access tokens by OAuth design.
 *
 * **Option B — static access token only**  
 * Set `ZOHO_ACCESS_TOKEN` only when you are **not** using the three refresh vars above.
 * Otherwise the refresh flow takes priority. Static tokens expire; update manually when 401.
 *
 * Optional:
 * - ZOHO_ACCOUNTS_BASE_URL (default https://accounts.zoho.com) — must match the **region**
 *   where the refresh token was issued (e.g. https://accounts.zoho.eu for EU).
 * - ZOHO_CRM_API_BASE (override CRM API host; otherwise uses `api_domain` from token refresh)
 * - ZOHO_REDIRECT_URI — required for authorization_code / `/api/zoho/start`. On **refresh**,
 *   it is sent whenever set (same as Postman). Set `ZOHO_OMIT_REDIRECT_URI_ON_REFRESH=true` only
 *   if you must omit `redirect_uri` on refresh (rare).
 * - ZOHO_OAUTH_TOKEN_HTTP_METHOD=`post` (default) | `get` — token URL must return JSON; Zoho
 *   reliably returns JSON for **POST** `application/x-www-form-urlencoded`. GET often returns HTML.
 * - ZOHO_WRITE_ACCESS_TOKEN_TO_ENV — when not `false`, each successful refresh updates `.env` with
 *   `ZOHO_ACCESS_TOKEN` + `ZOHO_ACCESS_TOKEN_EXPIRES_AT` (default on in `NODE_ENV=development`).
 *
 * Note: `grant_type=refresh_token` returns a **new access_token** each time; the
 * **refresh_token** string normally stays the same until you revoke it or re-run full OAuth.
 *
 * **Automatic setup (recommended):** open `GET /api/zoho/start` while logged into Zoho in the
 * browser. After consent, the app stores `refresh_token` in Postgres and renews `access_token`
 * automatically. Set `ZOHO_REDIRECT_URI` to your callback URL (e.g.
 * `http://localhost:57837/api/zoho/callback`) in both `.env` and Zoho API Console.
 *
 * Manual: `POST /api/zoho/exchange-code` with `{ "code": "..." }` also persists the refresh token.
 */

import { mirrorZohoAccessTokenToDotEnvFile } from "@/lib/zoho-access-token-env-mirror";
import { getZohoRedirectUri } from "@/lib/zoho-oauth";
import { loadZohoRefreshTokenFromDb } from "@/lib/zoho-token-store";

export interface WaitlistZohoLeadInput {
  first_name: string;
  last_name?: string | null;
  email: string;
  country?: string | null;
  english_level?: string | null;
  /** Mapped to CRM field Native_Language */
  native_language?: string | null;
  /** Mapped to CRM field Mobile */
  phone?: string | null;
}

interface ZohoTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  api_domain?: string;
  error?: string;
}

interface ZohoCrmRecordResult {
  code?: string;
  status?: string;
  message?: string;
  details?: { id?: string };
}

interface ZohoCrmBulkResponse {
  data?: ZohoCrmRecordResult[];
}

let cachedAccessToken: { token: string; expiresAtMs: number } | null = null;
let devRedirectInferWarned = false;
/** CRM host from last successful refresh (`api_domain`); used when `ZOHO_CRM_API_BASE` is unset */
let cachedCrmApiBaseFromToken: string | null = null;

/**
 * Strips BOM, wrapping quotes, and line breaks often accidentally pasted into `.env` values.
 */
function cleanZohoEnvValue(raw: string | undefined): string {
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
  // Zero-width / invisible chars from copy-paste (common in tickets / PDFs)
  s = s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, "").trim();
  return s;
}

function getZohoClientId(): string {
  return cleanZohoEnvValue(process.env.ZOHO_CLIENT_ID);
}

function getZohoClientSecret(): string {
  return cleanZohoEnvValue(process.env.ZOHO_CLIENT_SECRET);
}

function getZohoRefreshToken(): string {
  return cleanZohoEnvValue(process.env.ZOHO_REFRESH_TOKEN);
}

function getZohoStaticAccessToken(): string {
  return cleanZohoEnvValue(process.env.ZOHO_ACCESS_TOKEN);
}

/** Parsed from `.env` after a successful refresh mirror (ISO 8601 or epoch ms). */
function getZohoAccessTokenExpiresAtMsFromEnv(): number | null {
  const raw = cleanZohoEnvValue(process.env.ZOHO_ACCESS_TOKEN_EXPIRES_AT);
  if (!raw) return null;
  const asNum = Number(raw);
  if (Number.isFinite(asNum) && asNum > 1_000_000_000_000) return asNum;
  const parsed = Date.parse(raw);
  if (!Number.isNaN(parsed)) return parsed;
  return null;
}

function getAccountsBaseUrl(): string {
  const raw = cleanZohoEnvValue(process.env.ZOHO_ACCOUNTS_BASE_URL);
  if (raw) return raw.replace(/\/$/, "");
  // US / global Zoho Accounts (refresh tokens are tied to the DC where they were issued)
  return "https://accounts.zoho.com";
}

/** Never log full secrets; use for server-side debugging only. */
function maskZohoCredential(value: string, label: string): string {
  const s = value.trim();
  if (!s) return `${label}=(empty)`;
  if (s.length <= 14) return `${label}=len:${s.length} head:${s.slice(0, 3)}…`;
  return `${label}=len:${s.length} ${s.slice(0, 6)}…${s.slice(-6)}`;
}

async function resolveRefreshTokenForApi(): Promise<{
  token: string;
  source: "env" | "db" | "";
}> {
  const fromEnv = getZohoRefreshToken();
  if (fromEnv) return { token: fromEnv, source: "env" };
  const fromDb = (await loadZohoRefreshTokenFromDb()) ?? "";
  if (fromDb) return { token: fromDb, source: "db" };
  return { token: "", source: "" };
}

async function hasRefreshCredentialsAsync(): Promise<boolean> {
  const { token } = await resolveRefreshTokenForApi();
  return Boolean(getZohoClientId() && getZohoClientSecret() && token);
}

function getCrmApiBase(): string {
  const fromEnv = process.env.ZOHO_CRM_API_BASE?.trim().replace(/\/$/, "");
  if (fromEnv) return fromEnv;
  if (cachedCrmApiBaseFromToken) return cachedCrmApiBaseFromToken;
  return "https://www.zohoapis.com";
}

export async function isZohoConfiguredAsync(): Promise<boolean> {
  if (await hasRefreshCredentialsAsync()) return true;
  return Boolean(getZohoStaticAccessToken());
}

/**
 * Resolves the bearer token: uses a non-expired `ZOHO_ACCESS_TOKEN` from `.env` when present,
 * otherwise refresh (client + secret + refresh), otherwise a static token without expiry metadata.
 * After refresh, `ZOHO_ACCESS_TOKEN` + `ZOHO_ACCESS_TOKEN_EXPIRES_AT` can be written to `.env`
 * (see `mirrorZohoAccessTokenToDotEnvFile` in `zoho-access-token-env-mirror.ts`).
 */
async function resolveAccessTokenForCrm(): Promise<string> {
  const staticToken = getZohoStaticAccessToken();
  const staticExp = getZohoAccessTokenExpiresAtMsFromEnv();
  if (staticToken && staticExp !== null && Date.now() < staticExp - 60_000) {
    return staticToken;
  }
  if (await hasRefreshCredentialsAsync()) {
    return fetchAccessTokenViaRefresh();
  }
  if (staticToken) {
    return staticToken;
  }
  throw new Error(
    "Zoho: set ZOHO_ACCESS_TOKEN, or ZOHO_CLIENT_ID + ZOHO_CLIENT_SECRET + (ZOHO_REFRESH_TOKEN or complete OAuth via GET /api/zoho/start).",
  );
}

function zohoTokenFailureHint(error: string | undefined): string {
  if (error === "invalid_code") {
    return (
      " Common causes: (1) ZOHO_CLIENT_ID + ZOHO_CLIENT_SECRET + ZOHO_REFRESH_TOKEN must be from the **same** Zoho API Console client as in Postman (a refresh token is not portable across clients). " +
      "(2) ZOHO_REFRESH_TOKEN must be the refresh_token value, not an authorization code or access_token. " +
      "(3) ZOHO_ACCOUNTS_BASE_URL must match the DC where the token was created (e.g. accounts.zoho.com vs accounts.zoho.eu). " +
      "(4) ZOHO_REDIRECT_URI must match the redirect used when that refresh token was issued (try toggling ZOHO_OMIT_REDIRECT_URI_ON_REFRESH if you are sure Postman differs only by redirect_uri)."
    );
  }
  if (error === "invalid_client") {
    return " Check ZOHO_CLIENT_ID and ZOHO_CLIENT_SECRET; copy again from Zoho API Console (no extra spaces).";
  }
  return "";
}

function zohoTokenHttpMode(): "get" | "post" {
  const raw = cleanZohoEnvValue(process.env.ZOHO_OAUTH_TOKEN_HTTP_METHOD).toLowerCase();
  if (raw === "get") return "get";
  return "post";
}

async function readZohoTokenResponse(res: Response): Promise<ZohoTokenResponse> {
  const text = await res.text();
  const t = text.trim();
  if (t.startsWith("<") || t.startsWith("<!")) {
    throw new Error(
      `[zoho] OAuth token URL returned HTML (HTTP ${res.status}) instead of JSON. Use POST: unset ZOHO_OAUTH_TOKEN_HTTP_METHOD or set ZOHO_OAUTH_TOKEN_HTTP_METHOD=post. Verify ZOHO_ACCOUNTS_BASE_URL matches your Zoho region.`,
    );
  }
  try {
    return JSON.parse(t) as ZohoTokenResponse;
  } catch {
    throw new Error(
      `[zoho] OAuth token response was not valid JSON (HTTP ${res.status}): ${t.slice(0, 240)}`,
    );
  }
}

/**
 * OAuth token: Zoho returns JSON for POST x-www-form-urlencoded. GET may return an HTML page.
 */
async function exchangeRefreshTokenForAccessToken(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  redirectUri: string | undefined,
): Promise<{ res: Response; json: ZohoTokenResponse }> {
  const base = `${getAccountsBaseUrl()}/oauth/v2/token`;
  // Field order matches typical Postman x-www-form-urlencoded tabs (Zoho accepts any order; keeps parity for debugging).
  const params = new URLSearchParams();
  params.set("grant_type", "refresh_token");
  params.set("client_id", clientId);
  params.set("client_secret", clientSecret);
  params.set("refresh_token", refreshToken);
  if (redirectUri) {
    params.set("redirect_uri", redirectUri);
  }

  const mode = zohoTokenHttpMode();

  const postOnce = async () =>
    fetch(base, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: params.toString(),
    });

  const getOnce = async () => fetch(`${base}?${params.toString()}`, { method: "GET" });

  if (mode === "post") {
    const res = await postOnce();
    const json = await readZohoTokenResponse(res);
    return { res, json };
  }

  const res = await getOnce();
  const json = await readZohoTokenResponse(res);
  return { res, json };
}

async function fetchAccessTokenViaRefresh(): Promise<string> {
  const clientId = getZohoClientId();
  const clientSecret = getZohoClientSecret();
  const { token: refreshToken, source: refreshSource } = await resolveRefreshTokenForApi();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Zoho: set ZOHO_ACCESS_TOKEN, or ZOHO_CLIENT_ID + ZOHO_CLIENT_SECRET + ZOHO_REFRESH_TOKEN (or open GET /api/zoho/start to save refresh_token in the database).",
    );
  }

  const now = Date.now();
  if (cachedAccessToken && now < cachedAccessToken.expiresAtMs - 60_000) {
    return cachedAccessToken.token;
  }

  const omitRedirectOnRefresh =
    cleanZohoEnvValue(process.env.ZOHO_OMIT_REDIRECT_URI_ON_REFRESH).toLowerCase() === "true";

  const explicitRedirect = Boolean(cleanZohoEnvValue(process.env.ZOHO_REDIRECT_URI));
  const resolvedRedirect = omitRedirectOnRefresh ? "" : getZohoRedirectUri();
  const redirectForRefresh = resolvedRedirect || undefined;

  if (
    process.env.NODE_ENV === "development" &&
    !omitRedirectOnRefresh &&
    !explicitRedirect &&
    redirectForRefresh &&
    !devRedirectInferWarned
  ) {
    devRedirectInferWarned = true;
    console.warn(
      "[zoho] ZOHO_REDIRECT_URI is unset; using inferred redirect_uri for token refresh:",
      redirectForRefresh,
      "(set ZOHO_REDIRECT_URI for production / other ports)",
    );
  }

  const accountsBase = getAccountsBaseUrl();
  const debugOauth = cleanZohoEnvValue(process.env.ZOHO_DEBUG_OAUTH).toLowerCase() === "true";

  const logPayload = (phase: string) => {
    const envRefreshSet = Boolean(getZohoRefreshToken());
    console.warn(`[zoho:refresh:${phase}]`, {
      tokenUrl: `${accountsBase}/oauth/v2/token`,
      client_id: clientId,
      client_secret: maskZohoCredential(clientSecret, "secret"),
      refresh_token: maskZohoCredential(refreshToken, "refresh"),
      refresh_token_source: refreshSource,
      refresh_token_note: envRefreshSet
        ? "ZOHO_REFRESH_TOKEN in env is set — it overrides DB even if DB has a different token"
        : "refresh token came from DB (or empty)",
      redirect_uri_sent:
        redirectForRefresh ??
        (omitRedirectOnRefresh
          ? "(omitted — ZOHO_OMIT_REDIRECT_URI_ON_REFRESH=true)"
          : "(omitted — set ZOHO_REDIRECT_URI or ZOHO_APP_ORIGIN / NEXT_PUBLIC_APP_URL)"),
      ZOHO_OMIT_REDIRECT_URI_ON_REFRESH: omitRedirectOnRefresh ? "true" : "false/unset",
    });
  };

  if (debugOauth) {
    logPayload("request");
  }

  let { res, json } = await exchangeRefreshTokenForAccessToken(
    clientId,
    clientSecret,
    refreshToken,
    redirectForRefresh,
  );

  const refreshFailed = (r: Response, j: ZohoTokenResponse) =>
    !r.ok || Boolean(j.error) || !j.access_token;

  if (refreshFailed(res, json) && json.error === "invalid_code") {
    const altRedirect =
      redirectForRefresh !== undefined ? undefined : getZohoRedirectUri() || undefined;
    if (altRedirect !== redirectForRefresh) {
      console.warn("[zoho:refresh:retry]", {
        reason: "invalid_code",
        first_redirect_uri: redirectForRefresh ?? "(omitted)",
        second_redirect_uri: altRedirect ?? "(omitted)",
      });
      const second = await exchangeRefreshTokenForAccessToken(
        clientId,
        clientSecret,
        refreshToken,
        altRedirect,
      );
      res = second.res;
      json = second.json;
    }
  }

  if (!res.ok || json.error || !json.access_token) {
    logPayload("failed");
    const hint = zohoTokenFailureHint(json.error);
    throw new Error(
      `[zoho] token refresh failed: ${json.error ?? String(res.status)} ${JSON.stringify(json)}.${hint}`,
    );
  }

  const ttlSec = typeof json.expires_in === "number" ? json.expires_in : 3600;
  const expiresAtMs = now + ttlSec * 1000;
  cachedAccessToken = {
    token: json.access_token,
    expiresAtMs,
  };

  const domain = json.api_domain?.trim().replace(/\/$/, "");
  if (domain && !process.env.ZOHO_CRM_API_BASE?.trim()) {
    cachedCrmApiBaseFromToken = domain;
  }

  try {
    await mirrorZohoAccessTokenToDotEnvFile(json.access_token, expiresAtMs);
  } catch (e) {
    console.warn("[zoho] Could not mirror access token to .env:", e);
  }

  return json.access_token;
}

function invalidateAccessTokenCache(): void {
  cachedAccessToken = null;
}

function buildLeadRecord(input: WaitlistZohoLeadInput): Record<string, string> {
  const record: Record<string, string> = {
    First_Name: input.first_name.trim(),
    Email: input.email.trim(),
  };

  const last = input.last_name?.trim();
  if (last) {
    record.Last_Name = last;
  } else {
    // Zoho Leads typically require Last_Name; avoid failed inserts when optional on the form
    record.Last_Name = record.First_Name;
  }

  const country = input.country?.trim();
  if (country) record.Country_Name = country;

  const level = input.english_level?.trim();
  if (level) record.English_Level = level;

  const native = input.native_language?.trim();
  if (native) record.Native_Language = native;

  const phone = input.phone?.trim();
  if (phone) record.Mobile = phone;

  return record;
}

async function postLeadToZoho(accessToken: string, input: WaitlistZohoLeadInput): Promise<Response> {
  const url = `${getCrmApiBase()}/crm/v8/Leads`;
  const payload = { data: [buildLeadRecord(input)] };
  return fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

function assertLeadCreateOk(
  res: Response,
  json: ZohoCrmBulkResponse & { message?: string },
): void {
  if (!res.ok) {
    throw new Error(`[zoho] Leads POST HTTP ${res.status}: ${JSON.stringify(json)}`);
  }
  const row = json.data?.[0];
  const ok = row && (row.status === "success" || row.code === "SUCCESS");
  if (!ok) {
    throw new Error(`[zoho] Leads POST rejected: ${JSON.stringify(row ?? json)}`);
  }
}

/**
 * Creates one Lead in Zoho CRM (v8). Throws on HTTP or CRM-level failure.
 * With refresh credentials, invalidates cache and retries once on HTTP 401.
 */
export async function createZohoLeadFromWaitlist(input: WaitlistZohoLeadInput): Promise<void> {
  let accessToken = await resolveAccessTokenForCrm();
  let res = await postLeadToZoho(accessToken, input);
  let json = (await res.json()) as ZohoCrmBulkResponse & { message?: string };

  if (res.status === 401 && (await hasRefreshCredentialsAsync())) {
    invalidateAccessTokenCache();
    accessToken = await resolveAccessTokenForCrm();
    res = await postLeadToZoho(accessToken, input);
    json = (await res.json()) as ZohoCrmBulkResponse & { message?: string };
  }

  assertLeadCreateOk(res, json);
}

/**
 * Fire-and-forget safe wrapper: logs errors, never throws.
 * Prefer {@link createZohoLeadFromWaitlist} in API routes when CRM must run before DB.
 */
export async function tryCreateZohoLeadFromWaitlist(input: WaitlistZohoLeadInput): Promise<void> {
  if (!(await isZohoConfiguredAsync())) {
    console.warn(
      "[zoho] Skipping CRM sync: set client id + secret + refresh (env or DB via /api/zoho/start), or ZOHO_ACCESS_TOKEN",
    );
    return;
  }

  try {
    await createZohoLeadFromWaitlist(input);
  } catch (e) {
    console.error("[zoho] Failed to create Lead:", e);
  }
}
