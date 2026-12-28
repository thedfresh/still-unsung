import { judge, type Answer, type Verdict } from "./outcome.ts";
import { isPrivateAddress } from "./collect.ts";
import { isAllowed, NO_RULES, parseRobots, type RobotsRules } from "./robots.ts";

/**
 * The polite asking of the link check (HSA-657). One request at a time to each site, a wait
 * between two requests to the same site, the site's robots rules, and a generic client name
 * with no personal details. Sites are asked side by side.
 */

/** The client name: generic, with no contact detail of a person. */
export const CLIENT_NAME = "StillUnsungLinkCheck/1.0";
export const DEFAULT_WAIT_MS = 3_000;
/** A site that asks for a longer wait than the default. A robots "Crawl-delay" may ask for more still. */
export const SITE_WAIT_MS: Record<string, number> = { "gdsets.com": 20_000 };
export const MAX_HOPS = 5;
/** The longest wait that a robots "Crawl-delay" may ask for, in seconds. A site that asks for more is asked at this pace. */
export const MAX_CRAWL_DELAY_S = 60;
export const TIMEOUT_MS = 20_000;

/** What the check needs from outside, so a test can stand in for the network and the clock. */
export interface Outside {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

export const realOutside: Outside = {
  fetch: (url, init) => fetch(url, init),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
};

/** The site of an address, without "www.", as the wait table names it. */
export function siteOf(url: string): string {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
}

export function waitFor(site: string, robots: RobotsRules): number {
  return Math.max(SITE_WAIT_MS[site] ?? DEFAULT_WAIT_MS, Math.min(robots.crawlDelay ?? 0, MAX_CRAWL_DELAY_S) * 1000);
}

/** One site's lane: its requests wait in line, and each waits after the last one. */
class Lane {
  private tail: Promise<unknown> = Promise.resolve();
  private lastAt: number | null = null;
  wait = DEFAULT_WAIT_MS;

  constructor(private readonly outside: Outside) {}

  run<T>(job: () => Promise<T>): Promise<T> {
    const result = this.tail.then(async () => {
      if (this.lastAt !== null) {
        const idle = this.outside.now() - this.lastAt;
        if (idle < this.wait) await this.outside.sleep(this.wait - idle);
      }
      try {
        return await job();
      } finally {
        this.lastAt = this.outside.now();
      }
    });
    this.tail = result.catch(() => undefined);
    return result;
  }
}

type Reply = { status: number; location: string | null } | { status: null; noSuchHost: boolean };

/** True when a request failed because the site's name does not exist. */
function isNoSuchHost(error: unknown): boolean {
  return (error as { cause?: { code?: string } } | null)?.cause?.code === "ENOTFOUND";
}

export class Asker {
  private readonly lanes = new Map<string, Lane>();
  private readonly robots = new Map<string, Promise<RobotsRules | Verdict | null>>();
  /** The sites that answered 429 ("too many requests"): no more requests to them in this run. */
  private readonly stopped = new Set<string>();
  /** The addresses left unasked in this run, because their site had trouble. They keep their last stored result. */
  deferred = 0;

  constructor(private readonly outside: Outside) {}

  private lane(site: string): Lane {
    let lane = this.lanes.get(site);
    if (!lane) {
      lane = new Lane(this.outside);
      lane.wait = SITE_WAIT_MS[site] ?? DEFAULT_WAIT_MS;
      this.lanes.set(site, lane);
    }
    return lane;
  }

  /** The one GET of the check: the generic client name, a time limit, and no page read here. */
  private get(url: string, redirect: "manual" | "follow"): Promise<Response> {
    return this.outside.fetch(url, { method: "GET", redirect, headers: { "user-agent": CLIENT_NAME }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  }

  /** One request, no redirect followed. A failure to answer is a reply with no status. */
  private request(url: string): Promise<Reply> {
    return this.lane(siteOf(url)).run(async () => {
      try {
        const response = await this.get(url, "manual");
        // Read no page: the status says enough.
        await response.body?.cancel().catch(() => undefined);
        return { status: response.status, location: response.headers.get("location") };
      } catch (error) {
        return { status: null, noSuchHost: isNoSuchHost(error) };
      }
    });
  }

  /**
   * The robots rules of a site: asked once per run, and only when one of its addresses needs them.
   * When the file cannot be read (no such host, no answer, a server error), the check does not know
   * what the site allows, so it asks for no page there. That failure is the answer for each of the
   * site's addresses: a site that is gone must reach the list. Null for a 429: the site is only busy,
   * and waits for the next run. A 404 or another client error means no rules.
   */
  private rulesOf(url: string): Promise<RobotsRules | Verdict | null> {
    const origin = new URL(url).origin;
    let rules = this.robots.get(origin);
    if (!rules) {
      rules = (async () => {
        const text = await this.robotsText(`${origin}/robots.txt`);
        if (text === "BUSY") return null;
        if (typeof text === "object" && text !== null) return judge(url, { ...text, finalUrl: url, movedForGood: false });
        const parsed = text === null ? NO_RULES : parseRobots(text, CLIENT_NAME);
        const lane = this.lane(siteOf(url));
        lane.wait = waitFor(siteOf(url), parsed);
        return parsed;
      })();
      this.robots.set(origin, rules);
    }
    return rules;
  }

  /** The text of robots.txt; null when the site has none (4xx); "BUSY" for a 429; the failure for a server error or no answer. */
  private async robotsText(url: string): Promise<string | null | { status: number | null; noSuchHost: boolean }> {
    return this.lane(siteOf(url)).run(async () => {
      try {
        const response = await this.get(url, "follow");
        if (!response.ok) {
          await response.body?.cancel().catch(() => undefined);
          if (response.status === 429) return "BUSY";
          return response.status >= 500 ? { status: response.status, noSuchHost: false } : null;
        }
        return await response.text();
      } catch (error) {
        return { status: null, noSuchHost: isNoSuchHost(error) };
      }
    });
  }

  /**
   * Ask for one address, follow its redirects (each one a polite request), and judge the answer.
   * Null when the address is not asked in this run: a private address, or a site that answered 429.
   */
  async check(url: string): Promise<Verdict | null> {
    if (isPrivateAddress(url)) return null;
    const first = new URL(url);
    const site = siteOf(url);
    if (this.stopped.has(site)) return null;
    const rules = await this.rulesOf(url);
    if (!rules) return null;
    if ("outcome" in rules) return rules;
    if (!isAllowed(rules, first.pathname + first.search)) return { outcome: "SKIPPED", httpStatus: null, movedTo: null };
    let current = url;
    // The address after the last permanent hop that comes before any temporary one. A move counts
    // only when it is a move for good: a 301 to https and then a 302 to a consent page is a move to https.
    let permanent: string | null = null;
    let temporaryHop = false;
    for (let hop = 0; hop <= MAX_HOPS; hop++) {
      if (this.stopped.has(site)) return null;
      const reply = await this.request(current);
      if (reply.status === 429 && siteOf(current) === site) this.stopped.add(site);
      if (reply.status === null) return judge(url, { status: null, noSuchHost: reply.noSuchHost, finalUrl: permanent ?? current, movedForGood: permanent !== null });
      const redirects = reply.status >= 300 && reply.status < 400 && reply.location;
      if (!redirects) {
        const answer: Answer = { status: reply.status, finalUrl: permanent ?? current, movedForGood: permanent !== null };
        return judge(url, answer);
      }
      try {
        current = new URL(reply.location as string, current).toString();
      } catch {
        return { outcome: "TEMPORARY", httpStatus: reply.status, movedTo: null };
      }
      // A redirect to this machine or a private network is never followed.
      if (isPrivateAddress(current)) return null;
      if (reply.status === 301 || reply.status === 308) {
        if (!temporaryHop) permanent = current;
      } else {
        temporaryHop = true;
      }
    }
    // Too many redirects: the site is at fault, and may mend it.
    return { outcome: "TEMPORARY", httpStatus: null, movedTo: null };
  }

  /** Check addresses. The sites run side by side; the addresses of one site run in turn. An address that is not asked is left out of the result. */
  async checkAll(urls: string[], onDone?: (url: string, verdict: Verdict) => Promise<void>): Promise<Map<string, Verdict>> {
    const bySite = new Map<string, string[]>();
    for (const url of urls) {
      const site = siteOf(url);
      bySite.set(site, [...(bySite.get(site) ?? []), url]);
    }
    const out = new Map<string, Verdict>();
    await Promise.all(
      [...bySite.values()].map(async (list) => {
        for (const url of list) {
          const verdict = await this.check(url);
          if (!verdict) {
            this.deferred += 1;
            continue;
          }
          out.set(url, verdict);
          await onDone?.(url, verdict);
        }
      }),
    );
    return out;
  }
}
