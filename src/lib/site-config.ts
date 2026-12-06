/**
 * Site-wide branding and navigation, in one place. The name is final. No other file writes it
 * out, so a change to it stays one edit.
 */
export const SITE_NAME = "StillUnsung";
export const SITE_DESCRIPTION = "The Robert Hunter Performance Archive";

/**
 * The homepage's second paragraph under the welcome (HSA-390): the archive is a work in
 * progress, and readers can send information, recordings and corrections. The link text leads
 * to the contact page.
 */
export const HOME_INVITATION = {
  before: "The archive is a work in progress. There is still a lot to add and check. If you have information, recordings or corrections to share, please",
  link: { href: "/contact", label: "get in touch" },
  after: ".",
} as const;

/** The searches under the homepage's search box, as "For example:" links: a date, a song, a venue and a band. */
export const HOME_SEARCH_EXAMPLES: readonly string[] = ["1983-02-22", "Promontory Rider", "Keystone", "Comfort"];

/** The license line in the footer. */
export const LICENSE_TEXT = "CC BY 4.0, except where noted";
export const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

/** The second sentence of the footer's license line. */
export const COUNTS_NOTE = "The counts are provisional.";

/**
 * The main navigation: labels and order only (round 3). The logo is the link home. A link shows
 * only when its page has real content (`pagesWithContent`, `src/lib/data/menu/`), so "Guides"
 * stays hidden until a guide list page exists at `/guides`.
 */
export const MAIN_NAV: readonly { href: string; label: string }[] = [
  { href: "/shows", label: "Shows" },
  { href: "/songs", label: "Songs" },
  { href: "/places", label: "Places" },
  { href: "/bands", label: "Bands" },
  { href: "/people", label: "People" },
  { href: "/guides", label: "Guides" },
  { href: "/about", label: "About" },
];

/** The footer's links (round 3), in order. */
export const FOOTER_NAV: readonly { href: string; label: string }[] = [
  { href: "/about", label: "About" },
  { href: "/credits", label: "Credits and rights" },
  { href: "/credits#citing", label: "Citing the archive" },
  { href: "/shows-that-werent", label: "Shows that weren't" },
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
