/**
 * The class strings that the public pages share: section headings, links and the controls of a
 * list's form. One place, so every page looks the same.
 */

/**
 * The column of every public page (HSA-670): the site header, the tinted header, the body, the
 * cite line and the footer. One width and one padding, so the left edge is the same on every page
 * and the site header lines up with it. A narrow page keeps this column and limits its text inside it.
 */
export const PAGE_COLUMN = "mx-auto w-full max-w-page px-4 sm:px-6 lg:px-10";

/** The title of a text page (About, Bands): the heading serif, one size (user, 2026-12-23). A list page has the large title of `PageHero`. */
export const PAGE_TITLE = "font-display text-title font-semibold text-ink";
/** The heading of a section of a list page, in the heading serif. */
export const LIST_HEADING = "font-display text-2xl font-semibold text-ink";
/** The heading of a section on a record page. */
export const HEADING = "mb-2 text-lead font-semibold text-band-ink";
/** A small heading or label (HSA-455): normal case, semibold, in the muted grey. No capitals, no letter spacing. */
export const SMALL_LABEL = "text-small font-semibold";
export const SMALL_HEADING = `${SMALL_LABEL} text-muted`;
/** The small heading of a card in a side column (round 3). */
export const CARD_HEADING = `mb-3 ${SMALL_HEADING}`;
export const LINK = "text-gold-darker underline";
/** A link in a short line of facts: at least 24 pixels high, so it is a large enough tap target. */
export const SMALL_LINK = `${LINK} inline-flex min-h-6 items-center`;
/** A name or a date that is a link in a list: plain ink, underlined on hover and focus (`list-link` in `globals.css`), at least 24 pixels high. */
export const LIST_LINK = "list-link inline-flex min-h-6 items-center text-ink";
/** `LIST_LINK` in a muted row (a song only heard, HSA-581): grey. */
export const MUTED_LIST_LINK = "list-link inline-flex min-h-6 items-center text-muted hover:text-ink";
/** The name and the count of a row of the song and place lists (HSA-673): 17 px, semibold, in the serif, as drawn. */
export const LIST_ROW_TYPE = "font-display text-list-row font-semibold";
/** A small pill beside a fact, such as "fragment" or "Incomplete". */
export const PILL = "inline-flex items-center rounded-pill border border-line bg-paper px-2 text-label font-medium text-muted";

/**
 * A link in the text's own colour with a faint tan underline that darkens on hover (the show
 * page's header, direction C, HSA-572). The underline keeps it apart from the text around it.
 */
export const QUIET_LINK = "underline decoration-tan underline-offset-3 hover:decoration-current";

/**
 * A record's title as a link (a song, a show, a person): plain ink, underlined on hover and on
 * keyboard focus. The medium weight sets it apart from the text around it without colour, so it
 * passes axe `link-in-text-block`; the text around it must stay at the normal weight.
 */
export const TITLE_LINK = "font-medium text-ink underline-offset-3 hover:underline focus-visible:underline";

/**
 * `TITLE_LINK` in another text colour: the band's singer colour for a song that someone other
 * than Hunter sang, the body grey of a fragment, or the muted grey of a song Hunter sat out. The
 * weight still sets it apart.
 */
export function titleLinkIn(colour: "text-band-sing" | "text-body" | "text-muted"): string {
  return TITLE_LINK.replace("text-ink", colour);
}

/**
 * One tab of a page's views (the show page, the tapes page): plain words with no box; the current
 * tab has a band-coloured rule under it.
 */
export function viewTabClass(current: boolean): string {
  return `border-b-3 pb-2.5 pt-3 font-semibold ${current ? "border-band-bar text-ink" : "border-transparent text-body hover:border-band-bar/40 hover:text-ink"}`;
}

/** A box: a card with a border and a soft shadow (HSA-455: shared, so the public pages never import the admin's styles). */
export const CARD_CLASS = "min-w-0 break-words rounded-card border border-line bg-paper p-4 shadow-card";
/** A table in Markdown text: a wrapper that scrolls on a narrow screen, the table and its cells. */
export const TABLE_WRAP_CLASS = "overflow-x-auto rounded-card border border-line";
export const TABLE_CLASS = "w-full border-collapse text-left text-small";
export const TH_CLASS = "border-b border-line bg-surface px-3 py-3 font-semibold text-body";
export const TD_CLASS = "border-b border-line px-3 py-2 text-body";

/** A text box or a select in a list's form: at least 44 pixels high. */
export const CONTROL = "min-h-11 rounded-control border border-line bg-paper px-3 py-2 text-ink";
/** A label and its control in a list's form. */
export const FIELD = "flex flex-col gap-1 text-small font-medium text-ink";
/** The submit button of a list's form. */
export const BUTTON = "min-h-11 rounded-control bg-gold-darker px-4 py-2 font-semibold text-paper hover:bg-ink";
