import http, { type IncomingMessage, type ServerResponse } from "node:http";

/**
 * Headers about one connection, not the message (RFC 9110, section 7.6.1). Each side of the
 * forward sets its own, so they do not pass. Everything else passes unchanged.
 */
const HOP_BY_HOP = new Set(["connection", "keep-alive", "proxy-connection", "transfer-encoding", "te", "trailer", "upgrade"]);

/** Raw headers (name, value, name, value…) without the hop-by-hop ones and those `Connection` names. */
export function passingHeaders(raw: readonly string[]): string[] {
  const named = new Set<string>();
  for (let i = 0; i < raw.length; i += 2) {
    if (raw[i].toLowerCase() === "connection") for (const name of raw[i + 1].split(",")) named.add(name.trim().toLowerCase());
  }
  const kept: string[] = [];
  for (let i = 0; i < raw.length; i += 2) {
    const name = raw[i].toLowerCase();
    if (!HOP_BY_HOP.has(name) && !named.has(name)) kept.push(raw[i], raw[i + 1]);
  }
  return kept;
}

const agent = new http.Agent({ keepAlive: true });

/**
 * Hand a request to the Next.js server at `next` and send its answer back: the method, the path
 * and query, the headers (the `Host` too) and the body go as they came; the status, the headers
 * and the body come back as Next.js sends them, each part as soon as it arrives (a streamed page
 * streams). No redirect is followed. When Next.js does not answer, the reader gets a 502 page.
 */
export function forwardToNext(req: IncomingMessage, res: ServerResponse, next: URL, onFailure: (error: Error) => void): void {
  const upstream = http.request(
    {
      agent,
      protocol: next.protocol,
      hostname: next.hostname,
      port: next.port,
      method: req.method,
      path: req.url,
      // A flat list keeps each header's case and a repeated header as it came (`rawHeaders`).
      headers: passingHeaders(req.rawHeaders),
      setHost: false,
    },
    (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.statusMessage, passingHeaders(answer.rawHeaders));
      // Send each part at once: the head too, so a streamed page shows its first bytes early.
      res.flushHeaders();
      answer.pipe(res);
      answer.on("error", (error) => res.destroy(error));
    },
  );
  upstream.on("error", (error) => {
    // The reader left first (see below): nothing failed, and no one is there to answer.
    if (res.destroyed) return;
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    onFailure(error);
  });
  // A reader who leaves stops the request to Next.js too.
  res.on("close", () => {
    if (!res.writableFinished) upstream.destroy();
  });
  req.pipe(upstream);
}
