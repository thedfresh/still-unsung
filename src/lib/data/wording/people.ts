/**
 * Plain words for the public band and people pages (HSA-254). Pure: no database, no React.
 */
import { dateInSentence, publicDate, type DateParts } from "./dates";
import { capitalize } from "./review";
import { performerRole } from "./show-page";
import { joinWords } from "./shows";
import { HUNTER_BAND } from "@/lib/data/addresses/slugs";
import { HUNTER_KEY } from "@/lib/people/hunter";

/** The words of the band list. */
export const BAND_LIST_WORDS = {
  main: "Hunter's bands",
  other: "Early and ad hoc bands",
  sitIn: "Sit-ins",
  sitInText: "Bands he joined as a guest.",
  acts: "Shared bills",
  actsText: "Openers, headliners and co-headliners, with the number of shows when there is more than one. Only the bills recorded so far.",
} as const;

interface Span {
  totalShows: number;
  /** The first and last show date, as parts: a sentence words them with `dateInSentence`. */
  first: DateParts | null;
  last: DateParts | null;
}

/** The sentence on the shows: "The archive records 3 shows at it, from … to …." */
function span(facts: Span, verb: string): string {
  const { totalShows: total, first, last } = facts;
  if (total === 0 || !first || !last) return `The archive records no show ${verb} yet.`;
  if (total === 1) return `The archive records one show ${verb}, ${dateInSentence(first)}.`;
  return `The archive records ${total} shows ${verb}, from ${publicDate(first).text} to ${publicDate(last).text}.`;
}

/** What a band is to Hunter. */
interface BandRelation {
  isHunterBand: boolean;
  /** It only shared a bill with him. */
  billAct: boolean;
}

/** The line above a band's name. None for Hunter's own bands. */
export function bandLabel(band: BandRelation): string | undefined {
  if (band.isHunterBand) return undefined;
  return band.billAct ? "Act on the same bill" : "Band he sat in with";
}

/**
 * The words of Hunter's two pages (data-model item 226): his band page holds the shows he played
 * under his own name; his person page holds all of his shows, and the two link to each other. The
 * band page is never "a band" or "one of his own bands" in any text.
 */
export const HUNTER_SOLO_WORDS = {
  title: "Robert Hunter, solo",
  lead: "Shows Robert Hunter played under his own name, alone or with guests.",
  toPerson: "All his shows, with every band",
  toSolo: "His solo shows",
  personLead: "Every show Robert Hunter played in the archive, with every band and on his own.",
} as const;

/** True for the band page of Hunter's solo shows. */
export function isHunterSolo(band: { slug?: string | null }): boolean {
  return band.slug === HUNTER_BAND;
}

/** True for Hunter's own person page. */
export function isHunterPerson(person: { slug?: string | null }): boolean {
  return person.slug === HUNTER_KEY;
}

/** A band page's title: its name, except Hunter's solo page, which says what it is. */
export function bandTitle(band: { name: string; slug?: string | null }): string {
  return isHunterSolo(band) ? HUNTER_SOLO_WORDS.title : band.name;
}

/** The summary paragraph at the top of a band page, built from the data (SEO rules, section 7). */
export function bandSummary(facts: Span & BandRelation & { name: string; slug?: string | null }): string {
  if (isHunterSolo(facts)) return `${HUNTER_SOLO_WORDS.lead} ${span(facts, "under his own name")}`;
  if (facts.billAct) return `${facts.name} shared a bill with Robert Hunter. The archive records no show where he played with them.`;
  const what = facts.isHunterBand ? `${facts.name} is one of Robert Hunter's own bands.` : `${facts.name} is a band that Robert Hunter sat in with.`;
  return `${what} ${span(facts, "by the band")}`;
}

/** The summary paragraph at the top of a person page. It says what the archive records, never more. */
export function personSummary(facts: Span & { name: string; slug?: string | null; instruments: string[]; asMember: number; asGuest: number }): string {
  if (isHunterPerson(facts)) return `${HUNTER_SOLO_WORDS.personLead} ${span(facts, "with every band")}`;
  const plays = facts.instruments.length > 0 ? ` plays ${instrumentsText(facts.instruments)}` : " appears in the archive";
  return `${facts.name}${plays}. ${span(facts, "with them")}${rolesSentence(facts)}`;
}

/** " Of those, 8 as a member of a band and 2 as a guest." A part that is zero is left out; empty when one part is all of the shows. */
function rolesSentence(facts: { totalShows: number; asMember: number; asGuest: number }): string {
  const parts = [facts.asMember > 0 ? `${facts.asMember} as a member of a band` : "", facts.asGuest > 0 ? `${facts.asGuest} as a guest` : ""].filter(Boolean);
  if (facts.totalShows === 0 || parts.length === 0) return "";
  if (parts.length === 1 && facts.asMember + facts.asGuest === facts.totalShows) return "";
  return ` Of those, ${parts.join(" and ")}.`;
}

/** The labels of the person page's fact tiles (round 3, HSA-388). One show is "Only", never "First" or "Last". */
export const PERSON_FACT_LABELS = {
  shows: "Documented shows",
  first: "First documented appearance",
  last: "Last documented appearance",
  only: "Only documented appearance",
  bands: "Bands",
} as const;

/** The note under the shows tile: "2 as a member, 1 as a guest". A part that is zero is left out. Empty when there is no show. */
export function personRolesText(asMember: number, asGuest: number): string {
  return [asMember > 0 ? `${asMember} as a member` : "", asGuest > 0 ? `${asGuest} as a guest` : ""].filter(Boolean).join(", ");
}

/** The title and the table caption of the person page's appearances section (HSA-388). */
export const PERSON_SHOWS_TITLE = "Appearances";

/** The intro of the appearances section: where the rows come from. `uncounted` is the note on shows that do not count. */
export function personShowsIntro(uncounted: string): string {
  return `One line per show. They come from the band lineups and from the lineup of each show. ${uncounted}`;
}

/** "1 band", "3 bands". */
export function bandsText(count: number): string {
  return `${count} ${count === 1 ? "band" : "bands"}`;
}

/** A person's instruments as plain words: "guitar, bass and flute". Empty when none is recorded. */
export function instrumentsText(instruments: readonly string[]): string {
  return joinWords([...instruments]);
}

/** The headings of the person page's appearances table (HSA-388). */
export const PERSON_SHOW_COLUMNS = {
  date: "Date",
  band: "Band",
  venue: "Venue",
  role: "Member or guest",
  instruments: "Instruments",
} as const;

/** A person's part on one row of the appearances table: "Member", "Guest", "Guest, possible". */
export function appearanceRoleText(role: "member" | "guest", certainty: string): string {
  return capitalize(performerRole(role, certainty));
}

/** The bill line of a band or person page: "Shared a bill with Hunter at 3 shows; Hunter opened for them at 2". Null when none. */
export function billLineText(lines: { shared: number; openedFor: number }): string | null {
  if (lines.shared === 0) return null;
  const shared = `Shared a bill with Hunter at ${lines.shared} ${lines.shared === 1 ? "show" : "shows"}`;
  return lines.openedFor === 0 ? `${shared}.` : `${shared}; Hunter opened for them at ${lines.openedFor}.`;
}

/** Why a show row of a person's or band's list card has its tag (HSA-536): the tooltip. */
export function roleShowTagNote(tag: "private" | "not counted"): string {
  return tag === "private"
    ? "Not in the count: readers do not see this show, or this record or its entry is not public."
    : "Not in the count: the show is not listed (canceled, spurious, or Hunter did not play).";
}
