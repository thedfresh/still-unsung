import { mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { createElement } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SECURITY_HEADERS } from "@/lib/security-headers";
import { assetTable } from "@/public-server/assets";
import type { PageRoute } from "@/public-server/pages";
import { createPublicServer } from "@/public-server/server";
import { HEALTH_PATH } from "@/public-server/static-files";
import { notFound } from "@/public-server/stubs/next-navigation";

// The bundle resolves these to the stand-ins (scripts/public-server/build.ts); so does this test.
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/image", () => import("@/public-server/stubs/next-image"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));

/** What the stand-in Next.js server saw of each request. */
interface Seen {
  method: string;
  url: string;
  headers: http.IncomingHttpHeaders;
  body: string;
}

const seen: Seen[] = [];

/** A stand-in for Next.js: each path gives one kind of answer. */
function standInNext(): http.Server {
  return http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk: Buffer) => (body += chunk.toString()));
    req.on("end", () => {
      seen.push({ method: req.method ?? "", url: req.url ?? "", headers: req.headers, body });
      const pathname = new URL(req.url ?? "/", "http://x").pathname;
      if (pathname === "/shows/1980") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "X-Next": "page", "Set-Cookie": ["a=1", "b=2"] });
        res.end("<!DOCTYPE html><h1>Shows in 1980</h1>");
      } else if (pathname === "/old-slug") {
        res.writeHead(301, { Location: "/shows/new-slug" });
        res.end();
      } else if (pathname === "/deleted") {
        res.writeHead(410, { "Content-Type": "text/html" });
        res.end("<p>This page was removed.</p>");
      } else if (pathname === "/api/echo") {
        res.writeHead(201, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ got: body }));
      } else if (pathname === "/stream") {
        res.writeHead(200, { "Content-Type": "text/plain" });
        res.write("first part;");
        // The second part waits until the reader has the first.
        streamGate = () => res.end("second part");
      } else {
        res.writeHead(404, { "Content-Type": "text/html" });
        res.end("<h1>Page not found</h1>");
      }
    });
  });
}

let streamGate: (() => void) | null = null;
let next: http.Server;
let plain: http.Server;
let base = "";
let assetDir = "";
const logged: string[] = [];

/** Pages for the test: one that draws, one that gives null, one that calls `notFound()`, one that fails. */
const PAGES: PageRoute[] = [
  { pattern: /^\/sample$/, load: async () => ({ metadata: { title: "Sample – StillUnsung", description: "A sample page." }, body: createElement("h1", null, "A sample page") }) },
  { pattern: /^\/shows\/(\d{4})$/, load: async () => null },
  // Two routes on one address: the first passes it on, the second draws it.
  { pattern: /^\/second$/, load: async () => null },
  { pattern: /^\/sec.*$/, load: async () => ({ metadata: { title: "Second – StillUnsung" }, body: createElement("h1", null, "The second route") }) },
  { pattern: /^\/shows\/(.+)$/, load: async () => notFound() },
  {
    pattern: /^\/broken$/,
    load: async () => {
      throw new Error("the database is down");
    },
  },
];

const portOf = (server: http.Server) => (server.address() as AddressInfo).port;

beforeAll(async () => {
  next = standInNext();
  await new Promise<void>((resolve) => next.listen(0, "127.0.0.1", resolve));
  assetDir = await mkdtemp(path.join(tmpdir(), "public-server-"));
  await writeFile(path.join(assetDir, "styles.abc123.css"), "body{color:black}");
  await writeFile(path.join(assetDir, "source-serif-4.def456.woff2"), "font");
  await writeFile(path.join(assetDir, "icon.svg"), "<svg/>");
  const publicDir = path.resolve("public");
  const assets = assetTable(
    {
      stylesheet: "/_public/styles.abc123.css",
      islands: {},
      images: {},
      files: [
        { path: "/_public/styles.abc123.css", file: "styles.abc123.css", hashed: true },
        { path: "/_public/source-serif-4.def456.woff2", file: "source-serif-4.def456.woff2", hashed: true },
        { path: "/icon.svg", file: "icon.svg", hashed: false },
      ],
    },
    assetDir,
    publicDir,
    ["site.webmanifest", "icon-192.png", "images/still-unsung-logo.png"],
  );
  plain = createPublicServer({
    next: new URL(`http://127.0.0.1:${portOf(next)}`),
    assets,
    pages: PAGES,
    navItems: async () => [{ href: "/shows", label: "Shows" }],
    health: async () => ({ report: { status: "ok" }, httpStatus: 200 }),
    log: (line) => logged.push(line),
  });
  await new Promise<void>((resolve) => plain.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${portOf(plain)}`;
});

afterAll(async () => {
  await new Promise((resolve) => plain.close(resolve));
  await new Promise((resolve) => next.close(resolve));
  await rm(assetDir, { recursive: true, force: true });
});

const ask = (pathname: string, init?: RequestInit) => fetch(`${base}${pathname}`, { redirect: "manual", ...init });

/** True when the answer has every security header of `next.config.ts`. */
function hasSecurityHeaders(response: Response): boolean {
  return SECURITY_HEADERS.every((header) => response.headers.get(header.key) === header.value);
}

describe("the plain public server hands Next.js every request it does not serve", () => {
  it("answers a page as Next.js does: the status, the headers and the body", async () => {
    const response = await ask("/shows/1980?band=x");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-next")).toBe("page");
    expect(response.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    expect(await response.text()).toBe("<!DOCTYPE html><h1>Shows in 1980</h1>");
    expect(seen.at(-1)?.url).toBe("/shows/1980?band=x");
    // Its own answers carry the security headers; a forwarded answer carries Next.js's own.
    expect(response.headers.get("x-frame-options")).toBeNull();
  });

  it("passes a 301 back without following it, and a 404 and a 410 with their bodies", async () => {
    const moved = await ask("/old-slug");
    expect(moved.status).toBe(301);
    expect(moved.headers.get("location")).toBe("/shows/new-slug");
    const missing = await ask("/no-such-page");
    expect(missing.status).toBe(404);
    expect(await missing.text()).toBe("<h1>Page not found</h1>");
    const gone = await ask("/deleted");
    expect(gone.status).toBe(410);
    expect(await gone.text()).toBe("<p>This page was removed.</p>");
  });

  it("sends a POST unchanged: the method, the path, the headers (the Host too) and the body", async () => {
    const response = await ask("/api/echo?x=1", { method: "POST", body: "name=value&other=2", headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: "session=abc", "X-Custom": "kept" } });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ got: "name=value&other=2" });
    const request = seen.at(-1);
    expect(request).toMatchObject({ method: "POST", url: "/api/echo?x=1", body: "name=value&other=2" });
    expect(request?.headers).toMatchObject({ "content-type": "application/x-www-form-urlencoded", cookie: "session=abc", "x-custom": "kept", host: new URL(base).host });
  });

  it("streams an answer: the first part reaches the reader before Next.js ends it", async () => {
    const response = await ask("/stream");
    const reader = response.body!.getReader();
    const first = await reader.read();
    expect(new TextDecoder().decode(first.value)).toBe("first part;");
    streamGate?.();
    let rest = "";
    for (let part = await reader.read(); !part.done; part = await reader.read()) rest += new TextDecoder().decode(part.value);
    expect(rest).toBe("second part");
  });

  it("forwards an address a page does not serve: a null read and a notFound() both reach Next.js", async () => {
    expect(await (await ask("/shows/1980")).text()).toContain("Shows in 1980");
    const unknown = await ask("/shows/no-such-show");
    expect(unknown.status).toBe(404);
    expect(seen.at(-1)?.url).toBe("/shows/no-such-show");
  });

  it("forwards a path that starts with // : it reaches no static file and no page", async () => {
    for (const pathname of ["//x/icon.svg", "//icon.svg", "//sample", "//_public/styles.abc123.css"]) {
      const response = await ask(pathname);
      expect(response.status, pathname).toBe(404);
      expect(await response.text(), pathname).toBe("<h1>Page not found</h1>");
      expect(seen.at(-1)?.url, pathname).toBe(pathname);
    }
  });

  it("answers a request with a session cookie itself: a curator gets the plain page too", async () => {
    const before = seen.length;
    const page = await ask("/sample", { headers: { Cookie: "theme=dark; authjs.session-token=abc" } });
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("A sample page");
    expect(seen.length).toBe(before);
  });

  it("forwards a request from Next.js's client router unchanged, and answers the same address with HTML without it", async () => {
    const routerRequests: { path: string; headers: Record<string, string> }[] = [
      { path: "/sample", headers: { RSC: "1" } },
      { path: "/sample", headers: { "Next-Router-State-Tree": "%5B%22%22%5D" } },
      { path: "/sample", headers: { "Next-Router-Prefetch": "1" } },
      { path: "/sample", headers: { "Next-Router-Segment-Prefetch": "/_tree" } },
      { path: "/sample?_rsc=abc12", headers: {} },
      { path: "/sample?x=1&_rsc=abc12", headers: {} },
    ];
    for (const { path: address, headers } of routerRequests) {
      const response = await ask(address, { headers });
      expect(response.status, address).toBe(404);
      expect(seen.at(-1)?.url, address).toBe(address);
      for (const [name, value] of Object.entries(headers)) expect(seen.at(-1)?.headers[name.toLowerCase()], name).toBe(value);
    }
    expect((await ask("/sample?x=1")).status).toBe(200);
    expect((await ask("/sample?x_rsc=1")).status).toBe(200);
  });

  it("answers 502 with its error page when Next.js does not answer, and logs why", async () => {
    const down = createPublicServer({
      next: new URL("http://127.0.0.1:9"),
      assets: assetTable({ stylesheet: "/s.css", islands: {}, images: {}, files: [] }, assetDir, assetDir, []),
      pages: [],
      navItems: async () => [],
      health: async () => ({ report: {}, httpStatus: 200 }),
      log: (line) => logged.push(line),
    });
    await new Promise<void>((resolve) => down.listen(0, "127.0.0.1", resolve));
    const response = await fetch(`http://127.0.0.1:${portOf(down)}/shows`);
    await new Promise((resolve) => down.close(resolve));
    expect(response.status).toBe(502);
    expect(hasSecurityHeaders(response)).toBe(true);
    expect(await response.text()).toContain("Something went wrong");
    expect(logged.at(-1)).toMatch(/^502 GET \/shows: Next\.js at http:\/\/127\.0\.0\.1:9 did not answer/);
  });
});

describe("the plain public server's own answers", () => {
  it("serves the stylesheet and the font with a long cache, and the icons, the manifest and the images, all with the security headers", async () => {
    const cases: [string, string, string, string | null][] = [
      ["/_public/styles.abc123.css", "text/css; charset=utf-8", "public, max-age=31536000, immutable", "body{color:black}"],
      ["/_public/source-serif-4.def456.woff2", "font/woff2", "public, max-age=31536000, immutable", "font"],
      ["/icon.svg", "image/svg+xml", "public, max-age=0", "<svg/>"],
      ["/site.webmanifest", "application/manifest+json", "public, max-age=0", null],
      ["/icon-192.png", "image/png", "public, max-age=0", null],
      ["/images/still-unsung-logo.png", "image/png", "public, max-age=0", null],
    ];
    for (const [pathname, type, cache, body] of cases) {
      const response = await ask(pathname);
      expect(response.status, pathname).toBe(200);
      expect(response.headers.get("content-type"), pathname).toBe(type);
      expect(response.headers.get("cache-control"), pathname).toBe(cache);
      expect(hasSecurityHeaders(response), pathname).toBe(true);
      const text = await response.text();
      if (body !== null) expect(text, pathname).toBe(body);
    }
    expect(seen.some((request) => request.url.startsWith("/_public/") || request.url.startsWith("/images/"))).toBe(false);
  });

  it("answers the health check at its own path", async () => {
    const response = await ask(HEALTH_PATH);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(hasSecurityHeaders(response)).toBe(true);
    expect(await response.json()).toEqual({ status: "ok" });
  });

  it("draws a page whole: the document, its head, the frame and the body, with the security headers", async () => {
    const response = await ask("/sample");
    expect(response.status).toBe(200);
    expect(hasSecurityHeaders(response)).toBe(true);
    expect(response.headers.get("cache-control")).toBe("private, no-cache, no-store, max-age=0, must-revalidate");
    const html = await response.text();
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain("<title>Sample – StillUnsung</title>");
    expect(html).toContain('<link rel="stylesheet" href="/_public/styles.abc123.css"/>');
    expect(html).toMatch(/<a class="[^"]*" href="\/shows">Shows<\/a>/);
    expect(html).toContain("<h1>A sample page</h1>");
    expect(html).not.toContain("<script");
  });

  it("tries the next route that matches when a route gives null", async () => {
    const before = seen.length;
    const response = await ask("/second");
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("<h1>The second route</h1>");
    expect(seen.length).toBe(before);
  });

  it("answers 500 with its plain error page when a page fails, and logs the error", async () => {
    const response = await ask("/broken");
    expect(response.status).toBe(500);
    expect(hasSecurityHeaders(response)).toBe(true);
    const html = await response.text();
    expect(html).toContain("Something went wrong");
    expect(html).toContain("The page could not be shown.");
    expect(html).not.toContain("the database is down");
    expect(logged.at(-1)).toBe("500 GET /broken:");
  });
});
