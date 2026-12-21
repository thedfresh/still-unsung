/** The settings of the plain public server, from the environment. */
export interface PublicServerSettings {
  /** `PORT`: the port it listens on (3100). */
  port: number;
  /** `HOST`: the address it listens on (127.0.0.1: the web proxy in front of it is on the same machine). */
  host: string;
  /** `PUBLIC_SERVER_NEXT_URL`: the Next.js server that answers every request this server does not (http://127.0.0.1:3000). */
  next: URL;
  /**
   * `PUBLIC_SERVER_STORE_PAGES`: "on" keeps the one built show list of `/shows` and the date
   * addresses and uses it again until the archive changes (HSA-614, HSA-632); "off" (the default)
   * reads and draws every page whole for every request. Off
   * until the design and the reads are as fast as they can be (user, 2026-12-20); off again to
   * rule the store out when a page looks wrong.
   */
  storePages: boolean;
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
  const store = env.PUBLIC_SERVER_STORE_PAGES ?? "off";
  if (store !== "on" && store !== "off") problems.push(`PUBLIC_SERVER_STORE_PAGES must be "on" or "off", not "${store}".`);
  if (problems.length > 0 || !next) throw new Error(`The plain public server cannot start:\n- ${problems.join("\n- ")}`);
  return { port, host: env.HOST || "127.0.0.1", next, storePages: store === "on" };
}
