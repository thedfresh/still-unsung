import { readFileSync } from "node:fs";
import { prerender } from "react-dom/static";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteFrame } from "@/components/ui/site-frame";
import { TrafficNote } from "@/components/ui/traffic-script";
import { sourceFiles } from "@/lib/test-source-files";
import { trafficScript, UMAMI_DEFAULT_SCRIPT_URL } from "@/lib/traffic-count";
import { PlainFrame } from "@/public-server/plain-document";

// The bundle resolves these to the stand-ins (scripts/public-server/build.ts); so does this test.
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/image", () => import("@/public-server/stubs/next-image"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));
vi.mock("next/server", () => import("@/public-server/stubs/next-server"));
// `next/font` works only in a Next.js build.
vi.mock("@/app/quote-font", () => ({ quoteFont: { className: "quote" } }));
vi.mock("@/lib/data/menu", () => ({ mainNavItems: async () => [{ href: "/shows", label: "Shows" }] }));

const ID = "94db1cb1-74f4-4a40-ad6c-962362670409";

async function htmlOf(element: React.ReactElement): Promise<string> {
  const { prelude } = await prerender(element);
  return new Response(prelude).text();
}

afterEach(() => vi.unstubAllEnvs());

describe("trafficScript", () => {
  it("is off with no site ID, an empty one or one that is not a UUID", () => {
    expect(trafficScript({})).toBeNull();
    expect(trafficScript({ UMAMI_WEBSITE_ID: "  " })).toBeNull();
    expect(trafficScript({ UMAMI_WEBSITE_ID: "not-an-id" })).toBeNull();
  });
  it("uses the hosted script by default and a given https address", () => {
    expect(trafficScript({ UMAMI_WEBSITE_ID: ID })).toEqual({ src: UMAMI_DEFAULT_SCRIPT_URL, websiteId: ID });
    expect(trafficScript({ UMAMI_WEBSITE_ID: ID, UMAMI_SCRIPT_URL: "https://stats.example.org/u.js" })?.src).toBe("https://stats.example.org/u.js");
  });
  it("is off when the script address is not https or not an address", () => {
    expect(trafficScript({ UMAMI_WEBSITE_ID: ID, UMAMI_SCRIPT_URL: "http://stats.example.org/u.js" })).toBeNull();
    expect(trafficScript({ UMAMI_WEBSITE_ID: ID, UMAMI_SCRIPT_URL: "nonsense" })).toBeNull();
  });
});

describe("the public frame of both servers", () => {
  const frames = {
    "Next.js": () => <SiteFrame>page</SiteFrame>,
    "plain server": () => <PlainFrame nav={[{ href: "/shows", label: "Shows" }]} pathname="/shows">page</PlainFrame>,
  };
  for (const [name, frame] of Object.entries(frames)) {
    it(`${name}: holds the script once with an ID, and none without`, async () => {
      vi.stubEnv("UMAMI_WEBSITE_ID", ID);
      const on = new DOMParser().parseFromString(await htmlOf(frame()), "text/html");
      const scripts = on.querySelectorAll("script[data-website-id]");
      expect(scripts).toHaveLength(1);
      const script = scripts[0]!;
      expect(script.getAttribute("src")).toBe(UMAMI_DEFAULT_SCRIPT_URL);
      expect(script.hasAttribute("defer")).toBe(true);
      // The page views leave the query string out. The browser's "do not track" is kept.
      expect(script.getAttribute("data-exclude-search")).toBe("true");
      expect(script.getAttribute("data-do-not-track")).toBe("true");

      vi.stubEnv("UMAMI_WEBSITE_ID", "");
      const off = new DOMParser().parseFromString(await htmlOf(frame()), "text/html");
      expect(off.querySelectorAll("script")).toHaveLength(0);
    });
  }

  it("the drawn 404 page holds no script, even with an ID (an admin's bad address ends there)", async () => {
    vi.stubEnv("UMAMI_WEBSITE_ID", ID);
    const { default: NotFound, metadata } = await import("@/app/not-found");
    expect(metadata.robots).toEqual({ index: false });
    const page = new DOMParser().parseFromString(await htmlOf(<NotFound />), "text/html");
    expect(page.querySelector("h1")?.textContent).toBe("Error code 404: no page found at this address");
    expect(page.querySelectorAll("script[data-website-id]")).toHaveLength(0);
  });

  it("the credits sentence shows only when the script is on", async () => {
    vi.stubEnv("UMAMI_WEBSITE_ID", ID);
    expect(await htmlOf(<TrafficNote />)).toContain("Umami");
    vi.stubEnv("UMAMI_WEBSITE_ID", "");
    expect(await htmlOf(<TrafficNote />)).toBe("");
  });
});

describe("pages that never hold the script", () => {
  it("no admin or sign-in file draws it", () => {
    const files = sourceFiles("src/app/admin").concat(sourceFiles("src/components/admin"));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      if (file.endsWith(".test.ts") || file.endsWith(".test.tsx")) continue;
      expect(readFileSync(file, "utf8"), file).not.toMatch(/TrafficScript|traffic-script|traffic-count|umami/i);
    }
  });
  it("the admin frame does not use the public frame", () => {
    const layout = readFileSync("src/app/admin/(frame)/layout.tsx", "utf8");
    expect(layout).not.toMatch(/components\/ui\/(?:frame-layout|site-frame)|public-server/);
  });
});
