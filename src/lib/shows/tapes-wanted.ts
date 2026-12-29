import { TAPES_KNOWN_HEADING, TAPES_VIEW_LABELS } from "@/lib/data/wording/tapes-wanted";

/**
 * "Hunter on tape" (HSA-666; plan log, 2026-12-29): which view of the tapes page holds each public
 * show. Pure functions: no database, no React. The reader (`src/lib/data/public/tapes-wanted.ts`)
 * gives the facts; the page, the admin and the agent server read this one rule.
 *
 * - **Recordings** (the default view): a show with a public recording. An official release is not
 *   a recording (plan log, 2026-12-27).
 * - **Setlist, no recording:** a show with a song in its setlist and no public recording, a
 *   setlist known only from memory too (plan log, 2026-12-29). "Tapes we know exist" comes first.
 * - **No setlist or recording:** every other show with no public recording.
 * - **A manual choice wins over the rule**, a recording included: ALWAYS lists a show with a
 *   recording in the setlist view or the last view too, by its setlist; NEVER keeps a show out of
 *   both. Neither changes the Recordings view.
 * - **"Tapes we know exist"** (HSA-646; plan log, 2026-12-27): a show the curator marks "A tape is
 *   known to exist" is in the top section of the setlist view, with or without a setlist. A public
 *   recording takes it out of that view; only ALWAYS keeps it there. NEVER still wins.
 *
 * So each show is in exactly one view, except a show with a recording set to ALWAYS (in two) and a
 * show with no recording set to NEVER (in none).
 */

/** The curator's choice for a show; a show with no stored choice is AUTOMATIC. The schema's `TapeWantChoice`. */
export type TapeWantChoice = "AUTOMATIC" | "ALWAYS" | "NEVER";

/** The three views of the page, in the order of its tabs. */
export type TapesView = "recordings" | "setlist" | "none";

export const TAPES_VIEWS: readonly TapesView[] = ["recordings", "setlist", "none"];

/** The view at the plain address. */
export const DEFAULT_TAPES_VIEW: TapesView = "recordings";

/** The page's address (plan log, 2026-12-29). The old `/tapes-wanted` forwards to it for good (`next.config.ts`). */
export const TAPES_PATH = "/tapes";

/** The guide page that holds the page's introduction (plan log, 2026-12-20). Its slug stays; its address is `TAPES_PATH`. */
export const TAPES_WANTED_GUIDE = "tapes-wanted";

/** The query key of a view: `?view=setlist`, `?view=none`; no key is the Recordings view. */
export const TAPES_VIEW_KEY = "view";

/** The old page's query key (HSA-627): `?list=dated` was the list of every show with no recording. */
const OLD_LIST_KEY = "list";

type Query = URLSearchParams | Record<string, string | string[] | undefined>;

const first = (query: Query, key: string): string | undefined => {
  const value = query instanceof URLSearchParams ? (query.get(key) ?? undefined) : query[key];
  return Array.isArray(value) ? value[0] : value;
};

/**
 * The view an address asks for. Any other value is the Recordings view. The old `?list=dated`
 * opens "No setlist or recording", the shows only that list held; the old `?list=setlist` opens
 * the setlist view.
 */
export function tapesViewOf(query: Query): TapesView {
  const view = first(query, TAPES_VIEW_KEY);
  if (view === "setlist" || view === "none") return view;
  if (view === undefined) {
    const list = first(query, OLD_LIST_KEY);
    if (list === "dated") return "none";
    if (list === "setlist") return "setlist";
  }
  return DEFAULT_TAPES_VIEW;
}

/** The address of a view: the plain path for the Recordings view, `?view=<view>` for the others. */
export function tapesViewHref(view: TapesView): string {
  return view === DEFAULT_TAPES_VIEW ? TAPES_PATH : `${TAPES_PATH}?${TAPES_VIEW_KEY}=${view}`;
}

/** What the rule reads of one public show. */
export interface TapeWantFacts {
  choice: TapeWantChoice;
  /** The curator marked "A tape is known to exist" (HSA-646). */
  tapeKnown: boolean;
  /** At least one song in the public setlist (`tapeSongCounts`), from memory or not. */
  hasSongs: boolean;
  /** At least one public recording (`showsWithRecording`). */
  hasRecording: boolean;
}

/** The two sections of the setlist view (HSA-646): "Tapes we know exist" at the top, then the shows by year. Every other view has only "list". */
export type TapesSection = "known" | "list";

/** The views that hold the show, each with the show's section there. Empty when no view holds it. */
export function tapeViewsOf(facts: TapeWantFacts): { view: TapesView; section: TapesSection }[] {
  const views: { view: TapesView; section: TapesSection }[] = facts.hasRecording ? [{ view: "recordings", section: "list" }] : [];
  const wanted = facts.choice !== "NEVER" && (!facts.hasRecording || facts.choice === "ALWAYS");
  if (!wanted) return views;
  if (facts.tapeKnown) return [...views, { view: "setlist", section: "known" }];
  return [...views, { view: facts.hasSongs ? "setlist" : "none", section: "list" }];
}

/** The show's section in one view, or null when that view does not hold it. */
export function tapeSectionOf(view: TapesView, facts: TapeWantFacts): TapesSection | null {
  return tapeViewsOf(facts).find((one) => one.view === view)?.section ?? null;
}

/** What the rule reads of the stored show beside the curator's entry (the choice and the mark). */
export type TapeWantShowFacts = Omit<TapeWantFacts, "choice" | "tapeKnown">;

/** The three choices, in the order the show editor offers them (HSA-628), with their words. */
export const TAPE_WANT_CHOICES: ReadonlyArray<readonly [TapeWantChoice, string]> = [
  ["AUTOMATIC", "Automatic"],
  ["ALWAYS", "Always list it"],
  ["NEVER", "Never list it"],
];

/** The words of a choice: "Always list it". */
export const tapeWantChoiceWords = (choice: TapeWantChoice): string => TAPE_WANT_CHOICES.find(([value]) => value === choice)?.[1] ?? choice;

/**
 * What the choice "Automatic" does now for one show, in words (HSA-628): the view of the tapes
 * page that holds it, and why. `tapeKnown`: the mark "A tape is known to exist" as the editor has
 * it now (HSA-646).
 */
export function automaticWords(facts: TapeWantShowFacts, tapeKnown = false): string {
  const [shown] = tapeViewsOf({ ...facts, choice: "AUTOMATIC", tapeKnown });
  if (shown.view === "recordings") return `Listed under "${TAPES_VIEW_LABELS.recordings}" only: it has a recording.`;
  if (shown.section === "known") return `Listed under "${TAPES_KNOWN_HEADING}": a tape is known and no recording.`;
  if (shown.view === "setlist") return `Listed under "${TAPES_VIEW_LABELS.setlist}": a setlist and no recording.`;
  return `Listed under "${TAPES_VIEW_LABELS.none}": no known songs and no recording.`;
}
