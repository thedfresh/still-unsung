import { connection } from "next/server";
import type { BrowserReportingConfig } from "@/lib/reporting/config";
import { serverReportingSettings } from "@/lib/reporting/server";

/**
 * Hands the browser its error-reporting key and environment (HSA-27). It reads the server's
 * settings at request time, so a package built elsewhere reports from the server it runs on. With
 * no `SENTRY_DSN` it answers an empty object, and the browser loads no reporter.
 */
export async function GET() {
  await connection();
  const settings = serverReportingSettings(process.env);
  const config: BrowserReportingConfig = settings ? { dsn: settings.dsn, environment: settings.environment, release: settings.release } : {};
  return Response.json(config, { headers: { "Cache-Control": "no-store" } });
}
