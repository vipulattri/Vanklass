import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

const handleI18nRouting = createMiddleware(routing);

const isPublicRoute = createRouteMatcher([
  "/",
  "/sitemap.xml",
  "/robots.txt",
  "/:locale",
  "/:locale/(.*)",
  "/:locale/sign-in(.*)",
  "/:locale/sign-up(.*)",
  "/api/student-profiles/register(.*)",
  "/api/waitlist(.*)",
  "/api/zoho/exchange-code",
  "/api/zoho/start",
  "/api/zoho/callback",
]);

const ROLE_DASHBOARD_URLS: Record<string, string | undefined> = {
  student: process.env.NEXT_PUBLIC_STUDENT_DASHBOARD_URL,
  teacher: process.env.NEXT_PUBLIC_TEACHER_DASHBOARD_URL,
  admin: process.env.NEXT_PUBLIC_ADMIN_DASHBOARD_URL,
};

function getDashboardUrl(role: string): string | null {
  const url = ROLE_DASHBOARD_URLS[role];
  if (!url) {
    console.warn(`[middleware] Missing dashboard URL for role "${role}" — skipping redirect`);
    return null;
  }
  return url;
}

const localeRootRegex = new RegExp(
  `^\\/(${routing.locales.join("|")})\\/?$`
);

const isAuthRoute = createRouteMatcher([
  "/:locale/sign-in(.*)",
  "/:locale/sign-up(.*)",
]);

const isStaticFile = createRouteMatcher(["/sitemap.xml", "/robots.txt"]);

export default clerkMiddleware(async (auth, req) => {
  if (isStaticFile(req)) {
    return;
  }

  if (isAuthRoute(req)) {
    return Response.redirect(new URL("/", req.url));
  }

  if (req.nextUrl.pathname.startsWith("/api/")) {
    if (!isPublicRoute(req)) {
      await auth.protect();
    }
    return;
  }

  if (!isPublicRoute(req)) {
    await auth.protect();
  }

  // Redirect authenticated users from locale root to their role-based dashboard
  if (localeRootRegex.test(req.nextUrl.pathname)) {
    const { userId, sessionClaims } = await auth();
    if (userId) {
      const role = (sessionClaims?.metadata as { userRole?: string } | undefined)?.userRole;
      const dashboardUrl = role ? getDashboardUrl(role) : null;
      if (dashboardUrl) {
        return Response.redirect(new URL(dashboardUrl, req.url));
      }
    }
  }

  return handleI18nRouting(req);
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
