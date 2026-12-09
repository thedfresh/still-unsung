/**
 * Names for the per-worker test databases. The database in DATABASE_URL is the template, for
 * example `still_unsung_test`. Worker 3 gets `still_unsung_test_w3_test`: the name still ends in
 * `_test`, so the guard in assert-test-database.ts accepts it.
 */
export const WORKER_COUNT = 4;

export function templateDatabaseName(templateUrl: string): string {
  return decodeURIComponent(new URL(templateUrl).pathname.replace(/^\//, ""));
}

export function workerDatabaseName(templateUrl: string, workerId: number): string {
  return `${templateDatabaseName(templateUrl)}_w${workerId}_test`;
}

export function workerDatabaseUrl(templateUrl: string, name: string): string {
  const url = new URL(templateUrl);
  url.pathname = `/${encodeURIComponent(name)}`;
  return url.toString();
}
