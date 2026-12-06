/**
 * How the review words a selection that splits a show's draft from its lyric pages (HSA-373).
 * Pure: no database, no React.
 */

/** The row's tick of a variant is not ticked, but the variant it names is. */
export const tickLeftOutWording = (): string => "Tick the row's variant too, or untick it on the row.";

/** What a show change says when it names a new lyric record that its lyric page's draft no longer has. */
export const LYRIC_RECORD_GONE = "It names a variant that the lyric page's draft no longer has. Untick it on the row.";

/** The note beside a variant of the lyric part that a row can tick before it saves. */
export const NEW_VARIANT_NOTE = "new variant, made in this save";

/** The draft's label in the lyric page's top bar: the show's draft when the page opened from a show. */
export const draftLabelWording = (joined: boolean): string => (joined ? "Show's draft" : "Draft");

/** The top bar's discard button: with the show's draft, only the work's part goes. */
export const discardDraftWording = (joined: boolean): string => (joined ? "Discard the lyric changes" : "Discard the draft");

/** What the page says when its own draft could not be carried into the show's draft or discarded. */
export const STANDALONE_NOT_CHANGED = "The lyric page's own draft could not be changed. Try again.";

/** The notice that a work has a draft from its lyric page on its own, which the show's draft does not hold. */
export const standaloneNoticeWording = (changes: string, replaces: boolean): string =>
  `This work also has a draft from its lyric page on its own, with ${changes}. The show's draft does not hold it.${replaces ? " Carrying it in replaces the lyric changes in the show's draft." : ""}`;

export const CARRY_STANDALONE = "Carry it into the show's draft";
export const DISCARD_STANDALONE = "Discard it";

/** Where a row is in a show: "set 1, row 2". */
export const rowPlaceWording = (setPosition: number, row: number | string): string => `set ${setPosition}, row ${row}`;

/** Said on the lyric page when a change of the show blocks the save: the page cannot fix it. */
export const SHOW_CHANGE_BLOCKS = "Go back to the show to fix or untick it.";
