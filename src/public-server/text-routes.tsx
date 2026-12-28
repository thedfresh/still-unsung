import { AboutArticle, aboutPageMetadata } from "@/components/ui/text-pages/about-page";
import { ContactArticle, contactPageMetadata } from "@/components/ui/text-pages/contact-page";
import { CreditsArticle, creditsPageMetadata } from "@/components/ui/text-pages/credits-page";
import { GONE_METADATA, GoneBody } from "@/components/ui/text-pages/gone-page";
import { GuideArticle, guidePageMetadata } from "@/components/ui/text-pages/guide-route";
import { ShowsThatWerentArticle, showsThatWerentMetadata } from "@/components/ui/text-pages/shows-that-werent-page";
import { TapesWantedArticle, tapesWantedMetadata } from "@/components/ui/text-pages/tapes-wanted-page";
import { UpdatesArticle, updatesMetadata } from "@/components/ui/text-pages/updates-page";
import { resolve } from "@/lib/data/addresses";
import { tapesListOf } from "@/lib/shows/tapes-wanted";
import { updatesViewOf } from "@/lib/updates/updates-view";
import type { PageRoute } from "@/public-server/pages";

/**
 * The text pages on the plain server (HSA-612): `/about`, `/credits`, `/contact`,
 * `/shows-that-werent` and `/gone`, each drawn by the component the Next.js route draws. They read
 * no query, as the Next.js pages do, so any query key is allowed. `/gone` answers 200, as it does
 * on Next.js: only the proxy sends it with 410.
 */
export const TEXT_ROUTES: readonly PageRoute[] = [
  { pattern: /^\/about$/, load: async () => ({ metadata: await aboutPageMetadata(), body: <AboutArticle /> }) },
  { pattern: /^\/credits$/, load: async () => ({ metadata: await creditsPageMetadata(), body: <CreditsArticle /> }) },
  { pattern: /^\/contact$/, load: async () => ({ metadata: await contactPageMetadata(), body: <ContactArticle /> }) },
  { pattern: /^\/shows-that-werent$/, load: async () => ({ metadata: await showsThatWerentMetadata(), body: <ShowsThatWerentArticle /> }) },
  { pattern: /^\/gone$/, load: async () => ({ metadata: GONE_METADATA, body: <GoneBody /> }) },
];

/**
 * "Tapes we're looking for" on the plain server (HSA-627): `/tapes-wanted`, drawn by the component
 * the Next.js route draws, for the list the address asks for (`tapesListOf`). It reads no other
 * key, so any other key is allowed, as on the text pages.
 */
export const TAPES_WANTED_ROUTE: PageRoute = {
  pattern: /^\/tapes-wanted$/,
  async load(_match, url) {
    const list = tapesListOf(url.searchParams);
    return { metadata: await tapesWantedMetadata(list), body: <TapesWantedArticle list={list} /> };
  },
};

/**
 * Recent updates on the plain server (HSA-655): `/updates`, drawn by the component the Next.js
 * route draws, for the view the address asks for (`updatesViewOf`). Any other key is allowed.
 */
export const UPDATES_ROUTE: PageRoute = {
  pattern: /^\/updates$/,
  async load(_match, url) {
    const view = updatesViewOf(url.searchParams);
    return { metadata: await updatesMetadata(view), body: <UpdatesArticle view={view} /> };
  },
};

/**
 * The guide page on the plain server (HSA-612): `/guides/<slug>` of a public guide page. The page
 * is drawn only when `resolve` gives a guide page at this address, as `src/proxy.ts` asks it: an
 * unknown or private slug (404), a 301 (`/guides/about`) and a 302 go to Next.js.
 */
export const GUIDE_ROUTE: PageRoute = {
  pattern: /^\/guides\/([^/]+)$/,
  async load(match) {
    const answer = await resolve(match[0]);
    if (answer.type !== "record" || answer.kind !== "GuidePage") return null;
    return { metadata: await guidePageMetadata(match[1]), body: <GuideArticle slug={match[1]} /> };
  },
};
