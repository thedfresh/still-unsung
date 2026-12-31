import { prerender } from "react-dom/static";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { SiteFrame } from "@/components/ui/site-frame";
import { metadataFor } from "@/lib/seo/page-metadata";
import { HeadTags } from "@/public-server/head-tags";
import { PlainDocument, PlainFrame } from "@/public-server/plain-document";

// The bundle resolves these to the stand-ins (scripts/public-server/build.ts). Here Next.js's
// frame gets them too, so the two frames compare part for part.
vi.mock("next/link", () => import("@/public-server/stubs/next-link"));
vi.mock("next/image", () => import("@/public-server/stubs/next-image"));
vi.mock("next/navigation", () => import("@/public-server/stubs/next-navigation"));
vi.mock("next/server", () => import("@/public-server/stubs/next-server"));
vi.mock("@/lib/data/menu", () => ({ mainNavItems: async () => ITEMS }));

const ITEMS = [
  { href: "/shows", label: "Shows" },
  { href: "/songs", label: "Songs" },
];

/** The whole HTML of an element, once every part is ready (Next.js's menu is read in a Suspense boundary). */
async function htmlOf(element: React.ReactElement): Promise<string> {
  const { prelude } = await prerender(element);
  return new Response(prelude).text();
}

/** The parsed HTML in a `<body>`, with React's Suspense markers taken out. */
function parse(html: string): HTMLElement {
  const body = new DOMParser().parseFromString(`<body>${html.replace(/<!--.*?-->/g, "")}</body>`, "text/html").body;
  return body;
}

describe("the plain frame", () => {
  it("is SiteFrame's frame: the same skip link, header, logo, search box, main area and footer; only the menu differs", async () => {
    const next = parse(await htmlOf(<SiteFrame>page</SiteFrame>));
    const plain = parse(await htmlOf(<PlainFrame nav={ITEMS} pathname="/shows/1980">page</PlainFrame>));
    const [nextNav, plainNav] = [next, plain].map((frame) => frame.querySelector('nav[aria-label="Main"]')!);
    // The same links in both menus, as plain links in the plain one.
    const links = (nav: Element) => [...nav.querySelectorAll("a")].map((a) => [a.getAttribute("href"), a.textContent, a.getAttribute("aria-current"), a.className]);
    expect(links(plainNav)).toEqual([
      ["/shows", "Shows", "page", expect.stringContaining("text-gold-darker")],
      ["/songs", "Songs", null, expect.stringContaining("text-body")],
    ]);
    expect(links(nextNav).map(([href, label]) => [href, label])).toEqual(links(plainNav).map(([href, label]) => [href, label]));
    // Everything else is the same HTML.
    nextNav.replaceWith("MENU");
    plainNav.replaceWith("MENU");
    expect(plain.innerHTML).toBe(next.innerHTML);
    expect(plain.querySelector('header form[role="search"][action="/search"] input[name="q"]')).not.toBeNull();
    expect(plain.querySelector('header a[href="/"] img[src="/images/still-unsung-logo.png"]')).not.toBeNull();
  });

  it("gives the main area no tabindex, so Back keeps the reader's place on iOS (HSA-662)", () => {
    const frame = parse(renderToStaticMarkup(<PlainFrame nav={ITEMS} pathname="/">page</PlainFrame>));
    expect(frame.querySelector('a[href="#main"]')).not.toBeNull();
    expect(frame.querySelector("main#main")?.hasAttribute("tabindex")).toBe(false);
  });

  it("opens its menu on a phone with no script: a checkbox whose label is the menu button, and the list shows while it is ticked", () => {
    const frame = parse(renderToStaticMarkup(<PlainFrame nav={ITEMS} pathname="/">page</PlainFrame>));
    const nav = frame.querySelector('nav[aria-label="Main"]')!;
    const box = nav.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
    expect(nav.querySelector(`label[for="${box.id}"]`)?.textContent).toBe("Menu");
    expect(box.nextElementSibling?.nextElementSibling?.className).toMatch(/^hidden peer-checked:flex /);
    expect(frame.querySelector("script")).toBeNull();
    expect(nav.querySelector("button")).toBeNull();
  });
});

describe("HeadTags", () => {
  it("writes the title, description, canonical, robots and og: lines that pageMetadata gives", () => {
    const metadata = metadataFor("https://example.org", { title: "Songs – StillUnsung", description: "Every song.", path: "/songs", index: false });
    const head = parse(renderToStaticMarkup(<HeadTags metadata={metadata} />));
    const meta = (attribute: string, key: string) => head.querySelector(`meta[${attribute}="${key}"]`)?.getAttribute("content");
    expect(head.querySelector("title")?.textContent).toBe("Songs – StillUnsung");
    expect(meta("name", "description")).toBe("Every song.");
    expect(head.querySelector('link[rel="canonical"]')?.getAttribute("href")).toBe("https://example.org/songs");
    expect(meta("name", "robots")).toBe("noindex, follow");
    expect(meta("property", "og:title")).toBe("Songs – StillUnsung");
    expect(meta("property", "og:description")).toBe("Every song.");
    expect(meta("property", "og:url")).toBe("https://example.org/songs");
    expect(meta("property", "og:site_name")).toBe("StillUnsung");
    expect(meta("property", "og:locale")).toBe("en_US");
    expect(meta("property", "og:type")).toBe("website");
    expect(meta("property", "og:image")).toBe("https://example.org/images/share-image.png");
    expect(meta("property", "og:image:width")).toBe("1200");
    expect(meta("property", "og:image:height")).toBe("630");
    expect(meta("property", "og:image:alt")).toMatch(/^Still Unsung: The Robert Hunter Performance Archive/);
    expect(meta("name", "twitter:card")).toBe("summary_large_image");
    expect(meta("name", "twitter:image")).toBe("https://example.org/images/share-image.png");
    expect(meta("name", "twitter:image:alt")).toMatch(/^Still Unsung/);
    expect(head.querySelector('link[rel="alternate"][type="application/rss+xml"]')?.getAttribute("href")).toBe("https://example.org/rss.xml");
    expect(head.querySelector('link[rel="icon"][href="/icon.svg"]')).not.toBeNull();
  });

  it("writes no robots line for a page that is indexed", () => {
    const head = parse(renderToStaticMarkup(<HeadTags metadata={metadataFor("https://example.org", { title: "Songs", description: "Every song.", path: "/songs" })} />));
    expect(head.querySelector('meta[name="robots"]')).toBeNull();
  });
});

describe("PlainDocument", () => {
  it("is the root layout's document: the page's metadata over the root's, the manifest, the stylesheet", () => {
    const html = renderToStaticMarkup(
      <PlainDocument metadata={{ description: "One page." }} frame={{ stylesheet: "/_public/styles.abc.css", nav: ITEMS }} pathname="/">
        page
      </PlainDocument>,
    );
    expect(html).toMatch(/^<html lang="en" class="h-full antialiased"><head>/);
    expect(html).toContain('<link rel="manifest" href="/site.webmanifest" crossorigin="use-credentials"/>');
    expect(html).toContain("<title>StillUnsung</title>");
    expect(html).toContain('<meta name="description" content="One page."/>');
    expect(html).toContain('<link rel="stylesheet" href="/_public/styles.abc.css"/>');
    expect(html).toContain('<body class="min-h-full flex flex-col">');
  });
});
