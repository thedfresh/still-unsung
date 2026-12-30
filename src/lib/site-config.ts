/**
 * Site-wide branding and navigation, in one place. The name is final. No other file writes it
 * out, so a change to it stays one edit.
 */
export const SITE_NAME = "StillUnsung";
export const SITE_DESCRIPTION = "The Robert Hunter Performance Archive";

/** The site's logo, as a path in `public/` (the header draws it; the home page's `Organization` data names it). */
export const SITE_LOGO_PATH = "/images/still-unsung-logo.png";

/** The picture that a shared link to any public page shows (HSA-53): its path in `public/`, its size and its alt text. */
export const SHARE_IMAGE = {
  path: "/images/share-image.png",
  width: 1200,
  height: 630,
  alt: "Still Unsung: The Robert Hunter Performance Archive, 1961-2015. Setlists, stats and more.",
} as const;

/** The home page's description in search results and link cards (its description meta tag). */
export const HOME_DESCRIPTION = "Every known date and setlist of Robert Hunter's performing career, with the songs, the places and links to recordings.";

/**
 * The welcome at the top of the home page, in Markdown. It shows until a public guide page with
 * the slug `home` has a text; the curator edits that page in the admin. The first paragraph is
 * the large one.
 */
export const HOME_WELCOME = `Robert Hunter was a prolific songwriter responsible for some of the most iconic lyrics in rock history. He also spent fifty years working as a performing musician. ${SITE_NAME} documents every known date and setlist in his performing career.

Search by date, song or place to find setlists and show info. Listen to recordings, and even read Hunter's own notes on many of his performances from 1997 on. The archive is still growing: if you were at a show, have a tape or spot an error, please [get in touch](/contact). [More about the archive](/about).`;

/** The license line in the footer. */
export const LICENSE_TEXT = "CC BY 4.0, except where noted";
export const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

/** The sentence under the home page's chart of shows by year. */
export const COUNTS_NOTE = "The counts are provisional.";

/** The Explore page (HSA-667): the pages that are not a list of shows, songs, places or bands. */
export const EXPLORE_PATH = "/explore";

/**
 * The main navigation: labels and order only (round 3; plan log, 2026-12-29). The logo is the
 * link home. A link shows only when its page has real content (`pagesWithContent`,
 * `src/lib/data/menu/`). Explore always has its cards, so it always shows.
 */
export const MAIN_NAV: readonly { href: string; label: string }[] = [
  { href: "/shows", label: "Shows" },
  { href: "/songs", label: "Songs" },
  { href: "/places", label: "Places" },
  { href: "/bands", label: "Bands" },
  { href: EXPLORE_PATH, label: "Explore" },
  { href: "/about", label: "About" },
];

/** The footer's links (round 3), in order. */
export const FOOTER_NAV: readonly { href: string; label: string }[] = [
  { href: "/about", label: "About" },
  { href: "/credits", label: "Credits and rights" },
  { href: "/credits#citing", label: "Citing the archive" },
  { href: "/shows-that-werent", label: "Shows that weren't" },
  // HSA-655: proposed place; the user confirms it on staging.
  { href: "/updates", label: "Recent updates" },
  { href: "/rss.xml", label: "RSS feed" },
  { href: "/contact", label: "Contact" },
];

/**
 * The Buttondown list (A6.4). The form posts to Buttondown's embed address for this list name.
 * PLACEHOLDER: the user confirms the list name.
 */
export const NEWSLETTER_LIST = "stillunsung";
export const NEWSLETTER_ACTION = `https://buttondown.com/api/emails/embed-subscribe/${NEWSLETTER_LIST}`;

/** The contact address comes from the setting `CONTACT_EMAIL`, never from code. It is null when unset or invalid. */
export function contactEmail(env: Record<string, string | undefined> = process.env): string | null {
  const value = env.CONTACT_EMAIL?.trim();
  return value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? value : null;
}
