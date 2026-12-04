/**
 * Site-wide branding and navigation, in one place. The name is final. No other file writes it
 * out, so a change to it stays one edit.
 */
export const SITE_NAME = "StillUnsung";
export const SITE_DESCRIPTION = "The Robert Hunter Performance Archive";

/** The license line in the footer. */
export const LICENSE_TEXT = "CC BY 4.0, except where noted";
export const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";

/**
 * The main navigation: labels and order only. A link shows only when its page has real content
 * (`pagesWithContent`, `src/lib/data/menu/`).
 */
export const MAIN_NAV: readonly { href: string; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/shows", label: "Shows" },
  { href: "/songs", label: "Songs" },
  { href: "/places", label: "Places" },
  { href: "/bands", label: "Bands" },
  { href: "/people", label: "People" },
  { href: "/about", label: "About" },
];

/** The footer's own links: pages that exist but do not belong in the main menu. */
export const FOOTER_NAV: readonly { href: string; label: string }[] = [
  { href: "/credits", label: "Credits and rights" },
  { href: "/credits#citing", label: "Citing the archive" },
  { href: "/contact", label: "Contact" },
  { href: "/shows-that-werent", label: "Shows that weren't" },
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
