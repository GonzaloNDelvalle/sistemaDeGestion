import * as Sentry from "@sentry/nextjs";

// Sin SENTRY_DSN (o NEXT_PUBLIC_SENTRY_DSN) Sentry queda apagado. Por defecto no se envían datos personales.
Sentry.init({
  dsn: process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  tracesSampleRate: 0.1,
});
