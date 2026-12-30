/**
 * The words of the Explore page and of the featured cards that it shares with the home page
 * (HSA-667; plan log, 2026-12-29). Pure: no database, no React.
 *
 * PLACEHOLDER: the user writes the final text. Every sentence of these pages is here, so a change
 * is one edit. No sentence asks the reader for a tape (user, 2026-12-29): it states the fact and links.
 */

/** The Explore page's title, its menu label too. */
export const EXPLORE_TITLE = "Explore";

/** The sentence under the title. */
export const EXPLORE_INTRO = "Guides, collections and lists that cut across the shows, songs, places and bands.";

/** The page's description for search engines, shared links and `llms.txt`. */
export const EXPLORE_DESCRIPTION = "The Field Guide to Robert Hunter's performing career, his shows on tape, the archive's recent updates and the shows that weren't.";

/** The Field Guide card: its title, its sentences, its link and the label of its list of eras. */
export const FIELD_GUIDE_CARD = {
  title: "Field Guide",
  text: "A guided tour of Robert Hunter's fifty years on stage, era by era, with the recordings to hear first.",
  link: "Read the Field Guide",
  eras: "The eras",
} as const;

/** The Hunter on tape card: its sentences and its link. Its title is the page's (`TAPES_TITLE`). */
export const TAPES_CARD = {
  text: "Every public recording of a Hunter show, and the shows that have none.",
  link: "See the tapes",
} as const;

/** The words under the first count: "shows with a recording", "show with a recording". */
export const withRecordingWords = (count: number): string => `${count === 1 ? "show" : "shows"} with a recording`;

/** The words under the second count: "shows without one". */
export const withoutRecordingWords = (count: number): string => `${count === 1 ? "show" : "shows"} without one`;

/** The Recent updates card. Its title is the page's (`UPDATES_TITLE`). */
export const UPDATES_CARD = {
  text: "New shows and setlists, corrections and recordings, newest first.",
  link: "See the recent updates",
} as const;

/** The card of the shows that weren't: its title, its sentence and its link. */
export const SHOWS_THAT_WERENT_CARD = {
  title: "Shows that weren't",
  text: "Shows that were listed somewhere but were canceled, never took place, or had no Hunter on stage.",
  link: "See the shows that weren't",
} as const;

/** "Recently updated" on the home page: its heading, its line and the link to every update. */
export const RECENTLY_UPDATED = {
  title: "Recently updated",
  sub: "The shows with the newest changes, newest first.",
  link: "All recent updates",
} as const;
