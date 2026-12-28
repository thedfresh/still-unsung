/**
 * What the server hands the browser so it can report (HSA-27): the public key, the environment
 * name and the live release. An empty object means reporting is off. The key is read at run time
 * from `SENTRY_DSN`; a Sentry key is made to be public.
 */
export interface BrowserReportingConfig {
  dsn?: string;
  environment?: string;
  release?: string;
}
