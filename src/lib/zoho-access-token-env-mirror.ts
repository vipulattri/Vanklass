/**
 * Optionally persists a freshly issued Zoho access token into the project `.env` file
 * so the next `npm run dev` can use `ZOHO_ACCESS_TOKEN` + `ZOHO_ACCESS_TOKEN_EXPIRES_AT`
 * without calling the refresh endpoint again (until expiry).
 */

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

function clean(raw: string | undefined): string {
  if (!raw) return "";
  let s = raw.trim();
  if (s.charCodeAt(0) === 0xfeff) s = s.slice(1).trim();
  return s.replace(/[\u200B-\u200D\uFEFF\u2060]/g, "").trim();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Merge or append KEY=value lines (UTF-8, LF). */
export function mergeDotEnvKeys(content: string, pairs: Record<string, string>): string {
  let out = content.replace(/\r\n/g, "\n");
  if (out.length && !out.endsWith("\n")) out += "\n";

  for (const [key, value] of Object.entries(pairs)) {
    const line = `${key}=${value}`;
    const re = new RegExp(`^\\s*${escapeRegex(key)}\\s*=.*$`, "m");
    if (re.test(out)) {
      out = out.replace(re, line);
    } else {
      if (!out.endsWith("\n")) out += "\n";
      out += `${line}\n`;
    }
  }
  return out;
}

/**
 * When true (default in development), after each successful refresh we merge
 * `ZOHO_ACCESS_TOKEN` and `ZOHO_ACCESS_TOKEN_EXPIRES_AT` into `.env`.
 * Set `ZOHO_WRITE_ACCESS_TOKEN_TO_ENV=false` to disable.
 */
export function shouldMirrorZohoAccessTokenToDotEnv(): boolean {
  const v = clean(process.env.ZOHO_WRITE_ACCESS_TOKEN_TO_ENV).toLowerCase();
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  return process.env.NODE_ENV === "development";
}

export async function mirrorZohoAccessTokenToDotEnvFile(
  accessToken: string,
  expiresAtMs: number,
): Promise<void> {
  if (!shouldMirrorZohoAccessTokenToDotEnv()) return;

  const envPath = path.join(process.cwd(), ".env");
  const iso = new Date(expiresAtMs).toISOString();

  let existing = "";
  try {
    existing = await readFile(envPath, "utf8");
  } catch {
    // .env missing — create
  }

  const merged = mergeDotEnvKeys(existing, {
    ZOHO_ACCESS_TOKEN: accessToken,
    ZOHO_ACCESS_TOKEN_EXPIRES_AT: iso,
  });

  await writeFile(envPath, merged, "utf8");

  process.env.ZOHO_ACCESS_TOKEN = accessToken;
  process.env.ZOHO_ACCESS_TOKEN_EXPIRES_AT = iso;

  console.warn(
    "[zoho] Updated .env with ZOHO_ACCESS_TOKEN + ZOHO_ACCESS_TOKEN_EXPIRES_AT (ZOHO_WRITE_ACCESS_TOKEN_TO_ENV). Restart dev if something still reads env only at boot.",
  );
}
