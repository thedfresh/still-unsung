import { connection } from "next/server";
import { pingDatabase, readLiveReleaseFile } from "@/lib/data/health";
import { buildHealthReport, parseLiveRelease } from "@/lib/health";
import packageJson from "@/package.json";

/**
 * Health check for the deploy (zero-downtime switch-over and smoke tests).
 * Always runs at request time and does a real database round trip.
 * On a server that deploys by release tag, it also reports the live release tag and commit.
 */
export async function GET() {
  await connection();

  // pingDatabase reports a failure as false, without leaking error details.
  const databaseOk = await pingDatabase();
  const release = parseLiveRelease(await readLiveReleaseFile());

  const { report, httpStatus } = buildHealthReport(databaseOk, packageJson.version, release);
  return Response.json(report, {
    status: httpStatus,
    headers: { "Cache-Control": "no-store" },
  });
}
