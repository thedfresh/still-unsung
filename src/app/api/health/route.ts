import { connection } from "next/server";
import { checkHealth } from "@/lib/data/health";

/**
 * Health check for the deploy (zero-downtime switch-over and smoke tests).
 * Always runs at request time and does a real database round trip.
 * On a server that deploys by release tag, it also reports the live release tag and commit.
 * On prod it also reports the time of the newest backup, for the "Backup watch" workflow.
 */
export async function GET() {
  await connection();
  const { report, httpStatus } = await checkHealth();
  return Response.json(report, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}
