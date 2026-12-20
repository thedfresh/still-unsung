/** The settings of the plain public server, from the environment. */
export interface PublicServerSettings {
  /** `PORT`: the port it listens on (3100). */
  port: number;
  /** `HOST`: the address it listens on (127.0.0.1: the web proxy in front of it is on the same machine). */
  host: string;
  /** `PUBLIC_SERVER_NEXT_URL`: the Next.js server that answers every request this server does not (http://127.0.0.1:3000). */
  next: URL;
}

/**
 * Read the settings, with their defaults. `DATABASE_URL` must be set: the pages and the health
 * check read the database. A bad value stops the server with a message that names it.
 */
export function readSettings(env: Record<string, string | undefined>): PublicServerSettings {
  const problems: string[] = [];
  const port = Number(env.PORT ?? "3100");
  if (!Number.isInteger(port) || port < 0 || port > 65535) problems.push(`PORT must be a port number, not "${env.PORT}".`);
  let next: URL | null = null;
  try {
    next = new URL(env.PUBLIC_SERVER_NEXT_URL ?? "http://127.0.0.1:3000");
    if (next.protocol !== "http:") problems.push("PUBLIC_SERVER_NEXT_URL must be an http:// address of the Next.js server.");
  } catch {
    problems.push(`PUBLIC_SERVER_NEXT_URL must be an address, not "${env.PUBLIC_SERVER_NEXT_URL}".`);
  }
  if (!env.DATABASE_URL) problems.push("DATABASE_URL is not set.");
  if (problems.length > 0 || !next) throw new Error(`The plain public server cannot start:\n- ${problems.join("\n- ")}`);
  return { port, host: env.HOST || "127.0.0.1", next };
}
