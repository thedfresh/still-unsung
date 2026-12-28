import { startBrowserReporting } from "@/lib/reporting/browser";

// Report uncaught errors of the browser. With no key in the build, this starts nothing (HSA-27).
startBrowserReporting(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT);
