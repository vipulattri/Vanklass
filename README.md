# VanKlass Landing

Marketing and pre-launch landing experience for **VanKlass**, built with the Next.js App Router. It supports localized content, authenticated flows via Clerk, a waitlist backed by PostgreSQL, optional **Zoho CRM** lead creation, and server-side integration with the user-profile API for student onboarding.

---

## What’s in this repo

| Area | Details |
|------|---------|
| **Framework** | [Next.js 16](https://nextjs.org/) (App Router), React 19, TypeScript |
| **UI** | Tailwind CSS 4, [shadcn/ui](https://ui.shadcn.com/)-style components, [Motion](https://motion.dev/) |
| **i18n** | [next-intl](https://next-intl.dev/) — locales: `en`, `es`, `fr`, `ja`, `ko` (default: `en`) |
| **Auth** | [Clerk](https://clerk.com/) (`@clerk/nextjs`) with role-aware redirects to external dashboards |
| **Data** | [Prisma 7](https://www.prisma.io/) + PostgreSQL (`prelaunch_leads`, `zoho_integration`) |
| **CRM** | Zoho CRM Leads via OAuth (refresh token recommended); see `src/lib/zoho-crm.ts` |
| **Observability** | [Sentry](https://sentry.io/) (`@sentry/nextjs`), optional OpenTelemetry via `@vercel/otel` |
| **CI** | GitHub Actions: `npm ci` → `npm run lint` → `npm run build` on `main` |

---

## Recent updates

These are the substantive changes reflected in the current `main` branch history:

1. **Zoho CRM — mobile number on Leads (latest)**  
   Waitlist submissions that sync to Zoho now map the collected phone value to the CRM Lead field **`Mobile`** (previously **`Phone`**). This aligns the integration with how Leads are modeled in Zoho. Implementation: `buildLeadRecord` in `src/lib/zoho-crm.ts`.

2. **Environment documentation**  
   `.env.example` was expanded with Postgres connection notes (including Windows `127.0.0.1` vs `localhost`), Zoho OAuth variables (client id/secret, refresh token, regional accounts URL, redirect URI, token HTTP method), and optional OpenTelemetry settings.

3. **Repository baseline**  
   The project was initialized at the repo root as this Next.js landing application (replacing the stock create-next-app-only README with this document).

For a full file-level history, run `git log` locally.

---

## Prerequisites

- **Node.js 20** (matches CI in `.github/workflows/ci.yml`)
- **npm** (lockfile: `package-lock.json`)
- **Docker** (optional, for local Postgres via `docker-compose.yml`)

---

## Quick start

### 1. Install dependencies

```bash
npm ci
```

### 2. Environment variables

Copy `.env.example` to `.env` or `.env.local` and fill in values. At minimum for local full-stack behavior you will need:

- **`DATABASE_URL`** — PostgreSQL connection string  
- **Clerk** — standard Clerk keys (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, and related Clerk env vars from the Clerk dashboard)  
- **Optional — Zoho CRM** — `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN` (and region-specific `ZOHO_ACCOUNTS_BASE_URL` if applicable). When these are set, **`POST /api/waitlist` creates the Zoho Lead first**; on CRM failure the request does not persist to the database.  
- **Optional — user profile API** — `NEXT_PUBLIC_USER_PROFILE_API_BASE_URL` for proxied student registration from the app server  

Comments in `.env.example` describe Zoho setup, token refresh, and redirect URI pitfalls.

### 3. Database

Start Postgres (credentials match `.env.example` and `docker-compose.yml`):

```bash
npm run db:up
```

Apply migrations:

```bash
npx prisma migrate deploy
```

Generate the Prisma client (also runs on `postinstall` / `build`):

```bash
npx prisma generate
```

### 4. Run the dev server

```bash
npm run dev
```

The app is configured to listen on **port `57837`** (see `package.json`). Open:

`http://localhost:57837/en`  
(or another locale prefix: `/es`, `/fr`, `/ja`, `/ko`).

---

## npm scripts

| Script | Purpose |
|--------|---------|
| `npm run dev` | Next.js dev server (port **57837**) |
| `npm run build` | `prisma generate` then production build |
| `npm run start` | Start production server after build |
| `npm run lint` | ESLint |
| `npm run db:up` / `npm run db:down` | Start/stop Docker Compose Postgres |

---

## API routes (high level)

| Route | Role |
|--------|------|
| `POST /api/waitlist` | Validates input, optionally creates a **Zoho Lead**, then stores a row in **`prelaunch_leads`** |
| `GET /api/zoho/start`, `/api/zoho/callback`, `POST /api/zoho/exchange-code` | OAuth helpers to persist refresh token (env or DB) |
| `POST /api/student-profiles/register` | Authenticated proxy to the external user-profile API; updates Clerk `publicMetadata` (`studentId`, `userRole`) |
| `GET /api/student-profiles/me` | Authenticated profile fetch (protected unless listed as public in middleware) |

Public vs protected API behavior is defined in `src/middleware.ts`.

---

## Deployment notes

- **Build**: `npm run build` runs Prisma generate; ensure `DATABASE_URL` is available at build time if your host requires DB access during migrate/generate.  
- **Zoho**: Use a long-lived **refresh token** from Zoho’s token endpoint (not the short-lived browser `code` string alone). Regional `ZOHO_ACCOUNTS_BASE_URL` must match where the token was issued.  
- **Sentry / OTEL**: Configure `NEXT_PUBLIC_SENTRY_DSN` and, only when you have a reachable collector, `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` (see `src/instrumentation.ts` for dev vs prod behavior).

---

## Learn more

- [Next.js documentation](https://nextjs.org/docs)  
- [Prisma documentation](https://www.prisma.io/docs)  
- [next-intl documentation](https://next-intl.dev/docs)

---

## License / ownership

This is a **private** package (`"private": true` in `package.json`). Use and distribution are governed by your organization’s policies.
