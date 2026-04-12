import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 1.0,
  // Bugsink doesn't support sessions — wrap transport to filter them out
  transport: makeBugsinkTransport,
});

function makeBugsinkTransport(
  ...args: Parameters<typeof Sentry.makeFetchTransport>
) {
  const transport = Sentry.makeFetchTransport(...args);
  return {
    ...transport,
    send: (envelope: Parameters<typeof transport.send>[0]) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const items = (envelope as any)[1] as Array<[{ type?: string }, unknown]>;
      const filtered = items.filter(
        ([h]) => h.type !== "session" && h.type !== "sessions"
      );
      if (filtered.length === 0) return Promise.resolve({});
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return transport.send([(envelope as any)[0], filtered] as any);
    },
  };
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
