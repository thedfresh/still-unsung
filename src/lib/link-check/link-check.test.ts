import { describe, expect, it } from "vitest";
import { Asker, CLIENT_NAME, DEFAULT_WAIT_MS, MAX_CRAWL_DELAY_S, SITE_WAIT_MS, waitFor, type Outside } from "./ask";
import { checkableAddress } from "./collect";
import { holderView, uniqueHolders } from "./report";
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

describe("which addresses count", () => {
  it("refuses local and private network addresses", () => {
    for (const bad of ["http://localhost/a", "http://127.0.0.1/a", "https://10.1.2.3/a", "http://192.168.1.1/", "http://172.20.0.1/", "http://169.254.169.254/", "http://[::1]/", "http://[fd00::1]/", "http://printer.local/", "http://intranet/", "ftp://a.example/x"]) {
      expect(checkableAddress(bad), bad).toBeNull();
    }
    expect(checkableAddress("https://en.wikipedia.org/wiki/Mike_Wilhelm_(musician)#x")).toBe("https://en.wikipedia.org/wiki/Mike_Wilhelm_(musician)");
  });
});

describe("the holders in the admin list", () => {
  it("shows a note on a set, a segment or a recording as its show, by its date and label", () => {
    const show = { id: 7, name: "Show 1980-11-14 (Late)" };
    const views = [holderView("SEGMENT", 1234, undefined, show), holderView("SET", 5, undefined, show), holderView("SHOW", 7, undefined, show)];
    expect(views.every((view) => view.href === "/admin/shows/7" && view.label === show.name)).toBe(true);
    expect(uniqueHolders(views)).toHaveLength(1);
    expect(views[0].label).not.toMatch(/1234/);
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

  it("counts a move only up to the first temporary hop (a mixed chain)", async () => {
    const { outside } = standIn({
      "http://mix.example/page": { status: 301, location: "https://mix.example/page" },
      "https://mix.example/page": { status: 302, location: "https://mix.example/consent?next=page" },
      "https://mix.example/consent?next=page": { status: 200 },
      "https://mix.example/old": { status: 301, location: "/new" },
      "https://mix.example/new": { status: 302, location: "/consent" },
      "https://mix.example/consent": { status: 200 },
    });
    const verdicts = await new Asker(outside).checkAll(["http://mix.example/page", "https://mix.example/old"]);
    // http to https is no move, and the consent page is not where the link went.
    expect(verdicts.get("http://mix.example/page")?.outcome).toBe("OK");
    // A real move for good, then a temporary hop: the link moved to the address before the hop.
    expect(verdicts.get("https://mix.example/old")).toEqual({ outcome: "MOVED", httpStatus: 200, movedTo: "https://mix.example/new" });
  });

  it("never asks for a local or private address, or follows a redirect to one", async () => {
    const { outside, log } = standIn({ "https://out.example/a": { status: 302, location: "http://192.168.0.5/admin" } });
    const asker = new Asker(outside);
    const verdicts = await asker.checkAll(["http://localhost/x", "http://10.0.0.1/x", "http://[::1]/x", "http://intranet/x", "https://out.example/a"]);
    expect(verdicts.size).toBe(0);
    expect(log.map((entry) => new URL(entry.url).hostname)).not.toContain("192.168.0.5");
    expect(log.map((entry) => new URL(entry.url).hostname)).not.toContain("localhost");
    expect(asker.deferred).toBe(5);
  });

  it("asks for no page when robots.txt cannot be read, and stores that failure, so a site that is gone reaches the list", async () => {
    const { outside, log } = standIn({
      "https://dead.example/robots.txt": "nohost",
      "https://dead.example/a": "nohost",
      "https://sick.example/robots.txt": { status: 503 },
      "https://mute.example/robots.txt": "down",
    });
    const asker = new Asker(outside);
    const verdicts = await asker.checkAll(["https://dead.example/a", "https://dead.example/b", "https://sick.example/a", "https://mute.example/a"]);
    expect(verdicts.get("https://dead.example/a")?.outcome).toBe("GONE");
    expect(verdicts.get("https://dead.example/b")?.outcome).toBe("GONE");
    expect(verdicts.get("https://sick.example/a")).toEqual({ outcome: "TEMPORARY", httpStatus: 503, movedTo: null });
    expect(verdicts.get("https://mute.example/a")?.outcome).toBe("TEMPORARY");
    expect(log.every((entry) => entry.url.endsWith("/robots.txt"))).toBe(true);
    expect(asker.deferred).toBe(0);
  });

  it("leaves a site for the next run when its robots.txt answers 429", async () => {
    const { outside, log } = standIn({ "https://busy.example/robots.txt": { status: 429 } });
    const asker = new Asker(outside);
    expect((await asker.checkAll(["https://busy.example/a"])).size).toBe(0);
    expect(log).toHaveLength(1);
    expect(asker.deferred).toBe(1);
  });

  it("stops asking a site in this run after a 429 answer", async () => {
    const { outside, log } = standIn({ "https://busy.example/a": { status: 429 } });
    const asker = new Asker(outside);
    const verdicts = await asker.checkAll(["https://busy.example/a", "https://busy.example/b", "https://busy.example/c"]);
    expect(verdicts.get("https://busy.example/a")?.outcome).toBe("REFUSED");
    expect(verdicts.has("https://busy.example/b")).toBe(false);
    expect(log.filter((entry) => entry.url.includes("busy.example/") && !entry.url.endsWith("robots.txt"))).toHaveLength(1);
    expect(asker.deferred).toBe(2);
  });

  it("limits the wait that a crawl delay may ask for", () => {
    expect(waitFor("slow.example", { rules: [], crawlDelay: 100_000 })).toBe(MAX_CRAWL_DELAY_S * 1000);
    expect(waitFor("slow.example", { rules: [], crawlDelay: 11 })).toBe(11_000);
  });

  it("sends a generic client name with no personal detail", async () => {
    const { outside, log } = standIn({});
    await new Asker(outside).checkAll(["https://plain.example/a"]);
    expect(log.every((entry) => entry.agent === CLIENT_NAME)).toBe(true);
    expect(CLIENT_NAME).not.toMatch(/@|\.com|\.org/);
  });
});
