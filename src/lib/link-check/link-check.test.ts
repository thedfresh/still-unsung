import { describe, expect, it } from "vitest";
import { Asker, CLIENT_NAME, DEFAULT_WAIT_MS, SITE_WAIT_MS, type Outside } from "./ask";
import { isBroken, judge, MIN_RUN_GAP_MS, nextFailedRuns, sameAddress } from "./outcome";
import { isAllowed, parseRobots } from "./robots";

// HSA-657: the link check, against a stand-in for the outside sites and for the clock.

type Reply = { status: number; location?: string; body?: string } | "down" | "nohost";

/** A stand-in network: a table of replies by address, a fake clock, and a log of each request. */
function standIn(replies: Record<string, Reply>) {
  let clock = 1_000_000;
  const log: { url: string; at: number; agent: string | null }[] = [];
  const outside: Outside = {
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    fetch: async (url, init) => {
      log.push({ url, at: clock, agent: new Headers(init.headers).get("user-agent") });
      const reply = replies[url] ?? (url.endsWith("/robots.txt") ? { status: 404 } : { status: 200 });
      if (reply === "down") throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
      if (reply === "nohost") throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
      const headers = reply.location ? { location: reply.location } : undefined;
      return new Response(reply.body ?? "page", { status: reply.status, headers });
    },
  };
  return { outside, log };
}

describe("judge: what an answer means", () => {
  const ok = { finalUrl: "https://a.example/x", movedForGood: false };
  it("tells gone, moved, refused and temporary apart", () => {
    expect(judge("https://a.example/x", { ...ok, status: 200 }).outcome).toBe("OK");
    expect(judge("https://a.example/x", { ...ok, status: 404 }).outcome).toBe("GONE");
    expect(judge("https://a.example/x", { ...ok, status: 410 }).outcome).toBe("GONE");
    expect(judge("https://a.example/x", { ...ok, status: 403 }).outcome).toBe("REFUSED");
    expect(judge("https://a.example/x", { ...ok, status: 429 }).outcome).toBe("REFUSED");
    expect(judge("https://a.example/x", { ...ok, status: 503 }).outcome).toBe("TEMPORARY");
    expect(judge("https://a.example/x", { ...ok, status: null }).outcome).toBe("TEMPORARY");
    expect(judge("https://a.example/x", { ...ok, status: null, noSuchHost: true }).outcome).toBe("GONE");
    const moved = judge("https://a.example/x", { status: 200, finalUrl: "https://a.example/y", movedForGood: true });
    expect(moved).toEqual({ outcome: "MOVED", httpStatus: 200, movedTo: "https://a.example/y" });
  });

  it("does not call a move to https, to www or to a last slash a move", () => {
    expect(sameAddress("http://a.example/x", "https://www.a.example/x/")).toBe(true);
    expect(judge("http://a.example/x", { status: 200, finalUrl: "https://a.example/x/", movedForGood: true }).outcome).toBe("OK");
  });

  it("does not call a short redirect a move", () => {
    expect(judge("https://a.example/x", { status: 200, finalUrl: "https://a.example/login", movedForGood: false }).outcome).toBe("OK");
  });
});

describe("one failure alone does not mark a link broken", () => {
  it("counts failed runs in a row, and a good run clears the count", () => {
    const day = MIN_RUN_GAP_MS;
    let runs = nextFailedRuns(0, "GONE", null);
    expect(isBroken(runs)).toBe(false);
    runs = nextFailedRuns(runs, "GONE", day);
    expect(isBroken(runs)).toBe(true);
    expect(nextFailedRuns(runs, "OK", day)).toBe(0);
    expect(nextFailedRuns(runs, "SKIPPED", day)).toBe(0);
  });

  it("does not count a second run on the same day", () => {
    expect(nextFailedRuns(1, "TEMPORARY", 60_000)).toBe(1);
    expect(nextFailedRuns(1, "TEMPORARY", MIN_RUN_GAP_MS)).toBe(2);
  });
});

describe("robots rules", () => {
  const text = ["User-agent: *", "Disallow: /images/", "Allow: /images/ok", "Crawl-delay: 7", "", "User-agent: Other", "Disallow: /"].join("\n");
  it("reads the group for all clients, the longest match and the crawl delay", () => {
    const rules = parseRobots(text, CLIENT_NAME);
    expect(rules.crawlDelay).toBe(7);
    expect(isAllowed(rules, "/page")).toBe(true);
    expect(isAllowed(rules, "/images/a.jpg")).toBe(false);
    expect(isAllowed(rules, "/images/ok.jpg")).toBe(true);
  });

  it("prefers the group of the client's own name", () => {
    const rules = parseRobots(`User-agent: StillUnsungLinkCheck\nDisallow: /secret\n\nUser-agent: *\nDisallow: /`, CLIENT_NAME);
    expect(isAllowed(rules, "/page")).toBe(true);
    expect(isAllowed(rules, "/secret/x")).toBe(false);
  });

  it("allows everything when there is no text, or an empty Disallow", () => {
    expect(isAllowed(parseRobots("", CLIENT_NAME), "/x")).toBe(true);
    expect(isAllowed(parseRobots("User-agent: *\nDisallow:", CLIENT_NAME), "/x")).toBe(true);
  });
});

describe("the polite asking", () => {
  it("tells gone, moved, refused and temporary apart, and follows a redirect", async () => {
    const { outside } = standIn({
      "https://one.example/gone": { status: 404 },
      "https://one.example/old": { status: 301, location: "/new" },
      "https://one.example/new": { status: 200 },
      "https://one.example/private": { status: 403 },
      "https://one.example/down": "down",
      "https://one.example/temp": { status: 302, location: "/new" },
      "https://nowhere.example/x": "nohost",
    });
    const asker = new Asker(outside);
    const urls = ["gone", "old", "private", "down", "temp"].map((name) => `https://one.example/${name}`).concat("https://nowhere.example/x");
    const verdicts = await asker.checkAll(urls);
    expect(verdicts.get("https://one.example/gone")?.outcome).toBe("GONE");
    expect(verdicts.get("https://one.example/old")).toEqual({ outcome: "MOVED", httpStatus: 200, movedTo: "https://one.example/new" });
    expect(verdicts.get("https://one.example/private")?.outcome).toBe("REFUSED");
    expect(verdicts.get("https://one.example/down")?.outcome).toBe("TEMPORARY");
    expect(verdicts.get("https://one.example/temp")?.outcome).toBe("OK");
    expect(verdicts.get("https://nowhere.example/x")?.outcome).toBe("GONE");
  });

  it("waits between two requests to one site, and longer for gdsets.com", async () => {
    const { outside, log } = standIn({});
    await new Asker(outside).checkAll(["https://plain.example/a", "https://plain.example/b", "https://gdsets.com/a", "https://gdsets.com/b"]);
    const gaps = (host: string) => {
      const times = log.filter((entry) => new URL(entry.url).hostname === host).map((entry) => entry.at);
      return times.slice(1).map((time, at) => time - times[at]);
    };
    expect(gaps("plain.example").every((gap) => gap >= DEFAULT_WAIT_MS)).toBe(true);
    expect(gaps("gdsets.com").every((gap) => gap >= SITE_WAIT_MS["gdsets.com"])).toBe(true);
    expect(gaps("gdsets.com").length).toBeGreaterThan(0);
  });

  it("keeps to the crawl delay and the disallow rules of robots.txt", async () => {
    const { outside, log } = standIn({
      "https://rules.example/robots.txt": { status: 200, body: "User-agent: *\nDisallow: /images/\nCrawl-delay: 11" },
    });
    const verdicts = await new Asker(outside).checkAll(["https://rules.example/images/a.jpg", "https://rules.example/p1", "https://rules.example/p2"]);
    expect(verdicts.get("https://rules.example/images/a.jpg")?.outcome).toBe("SKIPPED");
    expect(log.some((entry) => entry.url.endsWith("/images/a.jpg"))).toBe(false);
    const pages = log.filter((entry) => /\/p[12]$/.test(entry.url)).map((entry) => entry.at);
    expect(pages[1] - pages[0]).toBeGreaterThanOrEqual(11_000);
  });

  it("sends a generic client name with no personal detail", async () => {
    const { outside, log } = standIn({});
    await new Asker(outside).checkAll(["https://plain.example/a"]);
    expect(log.every((entry) => entry.agent === CLIENT_NAME)).toBe(true);
    expect(CLIENT_NAME).not.toMatch(/@|\.com|\.org/);
  });
});
