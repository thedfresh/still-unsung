/**
 * The Sources box of the Complete view (HSA-634; plan log 2026-12-21, "the Complete view gets a
 * Sources box"; data-model items 132, 196 and 200). It says in one to three short lines where the
 * show's facts come from. Pure: no database, no React. The read is `loadShowCredits`
 * (`src/lib/data/public/show-credits-queries.ts`): the citations of the show record only.
 *
 * The rules:
 * - Up to three regular lines: Date/Venue (and the time), Setlist and Review.
 * - One source for everything has no label ("JerryBase"): a source cited for the whole show (no
 *   aspect), with nothing else listed. A show with no source has no box.
 * - Date/Venue stays one line when at least one source covers both the date and the venue. It splits
 *   into Date and Venue only when none does. A source that gives a part of it only (a pass that
 *   gives the date) is extra evidence there and is not listed. The time has its own line when no
 *   Date/Venue source gives it and another source does.
 * - A person is named on the line of each fact they gave or corrected, even when another source
 *   covers it, and only when their record is public. The name links only when they have a page.
 * - A setlist citation names where the setlist came from. With none, the show's recording is the
 *   setlist's source, with no citation (item 200 d).
 * - A recording reads "Circulating recording" or "Uncirculated recording" by its own "in
 *   circulation" mark, not by whether it has a link. Its type is on the Recordings card, not here.
 * - A private source that shows a tape exists (`TAPE_SOURCE_KINDS`), cited for the setlist, reads as
 *   a recording too: its kind and title are never given.
 * - A source whose kind is "review" is listed on the Review line, and only there.
 * - A blog post names the blog and its author, and links to the post: "Lost Live Dead (Corry Arnold)".
 *   It is a source of a blog kind, or one with an address on a blog host. The blog's name comes from
 *   Zotero, or from the brackets that end the source's title.
 * - A citation with no aspect covers the whole show. Other aspects (the lineup, the bill, the
 *   status) are not in the box.
 * - A private source gives no credit of its own, but the public person its citation names does ("From
 *   Jane Doe"). One exception: a citation whose place is a GDSets page
 *   gives "Poster on GDSets", from the source's kind only. Each image counts for the facts it is
 *   cited for, so a ticket that gives only the date is extra evidence beside a poster that gives
 *   both. The GDSets page shows once a line: a public citation of the GDSets source itself is left out on a line that has one.
 * - A citation may name the source that led us to its source (item 201): "Garcia: An American Life,
 *   via JerryBase". The via source is named by the same rules (a blog with its author). It links to
 *   its own page for this show when the show cites it with a web address as the place (JerryBase's
 *   event page), and otherwise to its own address. With a person too, both are named once each: "BAM magazine, via JerryBase and
 *   Bill Gallagher". A via source is not evidence: it adds no line and covers no fact. A private
 *   via source is never read, and the credit has no "via" for it.
 */
import { publicHref } from "@/lib/record-links";
import { contributorCredit, recordingCredit } from "@/lib/data/wording";

/**
 * A GDSets page: a secure address on gdsets.com, which starts with one of these (any case). The
 * read gives a private citation only when its place is one.
 */
export const GDSETS_PAGE_PREFIXES = ["https://gdsets.com/", "https://www.gdsets.com/"] as const;

/** The kinds of source that show a tape exists: its info file or track list, and its box. */
export const TAPE_SOURCE_KINDS = ["tape list", "tape box"] as const;

/** A public via source, as the box names it (item 201). The read gives none of a private one. */
export interface ViaSource {
  id: number;
  kind: string | null;
  title: string;
  /** The blog's or site's name from Zotero. */
  siteName: string | null;
  url: string | null;
  /** The source's first creator. */
  authorName: string | null;
  /** The creator's person page, only when the person has one. */
  authorSlug: string | null;
}

/** One citation of the show record, as the read gives it: public parts only. */
export interface CreditRow {
  id: number;
  aspect: string | null;
  sourceId: number | null;
  sourcePublic: boolean;
  /** The source's kind ("poster"). Of a private source, the read gives only this, and only for a GDSets page. */
  sourceKind: string | null;
  /** Null unless the source is public. */
  sourceTitle: string | null;
  /** The blog's or site's name from Zotero. Null unless the source is public. */
  siteName: string | null;
  /** Null unless the source is public. */
  sourceUrl: string | null;
  /** The source's first creator. Null unless the source is public. */
  authorName: string | null;
  /** The creator's person page, only when the person has one. */
  authorSlug: string | null;
  /** A public source's place; a private source's place only when it is a GDSets page. */
  place: string | null;
  recordingId: number | null;
  recordingPublic: boolean;
  /** The public recording is marked as in circulation. False for a private one. */
  recordingCirculates: boolean;
  /** A private tape source cited for the setlist (`TAPE_SOURCE_KINDS`): the box says only that there is a recording. */
  tape: boolean;
  contributorId: number | null;
  /** Null unless the person is public. */
  contributorName: string | null;
  /** The person's page, only when they have one. */
  contributorSlug: string | null;
  /** The source that led us to the cited one; null when there is none or it is private. */
  via: ViaSource | null;
}

/** One piece of a credit's words, linked or not. */
export interface CreditPart {
  text: string;
  href: string | null;
}

/** One source on a line: "BAM magazine, via Bill Gallagher". */
export interface SourceCredit {
  key: string;
  parts: CreditPart[];
}

export type SourcesBoxLabel = "Date/Venue" | "Date" | "Venue" | "Time" | "Setlist" | "Review";

/** One line of the box. The label is null when one source gives everything. */
export interface SourcesBoxLine {
  label: SourcesBoxLabel | null;
  credits: SourceCredit[];
}

/** What the box needs to know of the show besides its citations. */
export interface SourcesBoxShow {
  /** The show has a time the page prints. */
  hasTime: boolean;
  /** The show has a setlist. */
  hasSetlist: boolean;
  /** For each of its public recordings: true when it is marked as in circulation. */
  recordings: boolean[];
}

type Fact = "date" | "venue" | "time" | "setlist";
const WHOLE_SHOW: readonly Fact[] = ["date", "venue", "time", "setlist"];

/** The facts of the box that one citation's aspect covers. A citation with no aspect covers the whole show. */
function factsOf(aspect: string | null): readonly Fact[] {
  if (aspect === null) return WHOLE_SHOW;
  const one: Partial<Record<string, Fact>> = { SHOW_DATE: "date", SHOW_PLACE: "venue", SHOW_TIME: "time", SHOW_SETLIST: "setlist" };
  return one[aspect] ? [one[aspect]] : [];
}

/** A secure web address, or null: only such an address becomes a link. */
function secureUrl(text: string | null): string | null {
  return text && /^https:\/\/\S+$/i.test(text.trim()) ? text.trim() : null;
}

/** True when the text is the address of a GDSets page and nothing else: a private place with words after it gives nothing. */
export function isGdsetsPage(url: string | null): boolean {
  const lower = url?.toLowerCase() ?? "";
  return !/\s/.test(lower) && GDSETS_PAGE_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** The hosts of blogs: a post there is a blog post, though its source's kind says only "website". */
const BLOG_HOST = /^https:\/\/[^/]+\.(?:blogspot|wordpress)\.com(?:\/|$)/i;
const isBlog = (kind: string | null, url: string | null) => /blog/i.test(kind ?? "") || BLOG_HOST.test(secureUrl(url) ?? "");
/** The site's name that a source's title ends with, in brackets: "A Post About The Show (Test Blog)". */
const nameAfterTitle = (title: string) => /\(([^()]+)\)\s*$/.exec(title)?.[1].trim() ?? null;
const isReview = (kind: string | null) => kind !== null && kind.trim().toLowerCase() === "review";

/** "Poster", "Poster and ticket", "Poster, ticket and pass". */
function kindsWords(kinds: string[]): string {
  const names = [...new Set(kinds.map((kind) => kind.trim().toLowerCase() || "image"))].sort();
  const list = names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return capital(list);
}

/** What one citation credits before the person: a public source, a GDSets page, a public recording, or nothing. */
type Evidence = { key: string; creditKey: string } & (
  | { kind: "source"; parts: CreditPart[]; review: boolean; gdsetsSite: boolean }
  | { kind: "gdsets"; page: string; sourceKind: string; review: boolean }
  | { kind: "recording"; parts: CreditPart[] }
);

const isReviewUnit = (evidence: Evidence | null) => evidence !== null && evidence.kind !== "recording" && evidence.review;

/** A public source's name: its title, or a blog's name with its author ("Lost Live Dead (Corry Arnold)"). */
function sourceParts(source: Omit<ViaSource, "id">, href: string | null): CreditPart[] {
  const blog = isBlog(source.kind, source.url);
  const parts: CreditPart[] = [{ text: blog ? (source.siteName ?? nameAfterTitle(source.title) ?? source.title) : source.title, href }];
  if (blog && source.authorName) {
    parts.push({ text: " (", href: null }, { text: source.authorName, href: publicHref("Person", source.authorSlug) }, { text: ")", href: null });
  }
  return parts;
}

/** The one credit for a recording, so that two recordings of a kind are one credit on a line. */
function recordingEvidence(key: string, circulates: boolean): Extract<Evidence, { kind: "recording" }> {
  return { kind: "recording", key, creditKey: `recording:${circulates}`, parts: [{ text: recordingCredit(circulates), href: null }] };
}

function evidenceOf(row: CreditRow, show: SourcesBoxShow): Evidence | null {
  if (row.sourceId !== null && row.sourcePublic) {
    const href = secureUrl(row.place) ?? secureUrl(row.sourceUrl);
    const source = { kind: row.sourceKind, title: row.sourceTitle ?? "", siteName: row.siteName, url: row.sourceUrl, authorName: row.authorName, authorSlug: row.authorSlug };
    const parts = sourceParts(source, href);
    const key = `source:${row.sourceId}`;
    return { kind: "source", key, creditKey: key, parts, review: isReview(row.sourceKind), gdsetsSite: isGdsetsPage(href) };
  }
  if (row.sourceId !== null && isGdsetsPage(row.place)) {
    // A private image: only its kind, the fact and the GDSets page (item 200 f).
    return { kind: "gdsets", key: `source:${row.sourceId}`, creditKey: `gdsets:${row.place}`, page: row.place!, sourceKind: row.sourceKind ?? "", review: isReview(row.sourceKind) };
  }
  if (row.recordingId !== null && row.recordingPublic) {
    return recordingEvidence(`recording:${row.recordingId}`, row.recordingCirculates);
  }
  // The tape itself may be a recording of the show, though the citation names only its list or box.
  if (row.tape) return recordingEvidence(`source:${row.sourceId}`, show.recordings.includes(true));
  return null;
}

/** A person on a source's citation, or alone, or a via source: the name, and the facts it led to. */
interface Teller {
  parts: CreditPart[];
  facts: Set<Fact>;
}

/** One source (or one person alone) with all the facts it covers, whoever sent each citation of it. */
interface Unit {
  /** The credit it gives: images on one GDSets page share one ("Poster and ticket on GDSets"). */
  creditKey: string;
  facts: Set<Fact>;
  /** One of its citations has no aspect: the source gave the whole show. */
  wholeShow: boolean;
  /** Null for a person alone. */
  evidence: Evidence | null;
  people: Map<number, Teller>;
  /** The public sources that led us to it, by ID (item 201). */
  vias: Map<number, Teller>;
}

/** Add a name to a unit's people or via sources, with the facts of one citation. */
function tell(tellers: Map<number, Teller>, id: number, parts: CreditPart[], facts: readonly Fact[]) {
  const teller: Teller = tellers.get(id) ?? { parts, facts: new Set() };
  for (const fact of facts) teller.facts.add(fact);
  tellers.set(id, teller);
}

/** The GDSets site as a source: by its address, or by its name when it has none stored. */
const isGdsetsSite = (source: ViaSource) => isGdsetsPage(secureUrl(source.url)) || source.title.trim().toLowerCase() === "gdsets";

/** The via source of a citation, if the box names it: only beside a source, and never a GDSets page beside its own images. */
function viaOf(row: CreditRow, evidence: Evidence | null): ViaSource | null {
  if (!row.via || !evidence || evidence.kind === "recording") return null;
  return evidence.kind === "gdsets" && isGdsetsSite(row.via) ? null : row.via;
}

/** Each public source's page for this show: the first web address among the places it is cited with. */
function showPagesOf(rows: CreditRow[]): Map<number, string> {
  const pages = new Map<number, string>();
  for (const row of rows) {
    const page = row.sourcePublic ? secureUrl(row.place) : null;
    if (row.sourceId !== null && page && !pages.has(row.sourceId)) pages.set(row.sourceId, page);
  }
  return pages;
}

function unitsOf(rows: CreditRow[], show: SourcesBoxShow): Unit[] {
  const units = new Map<string, Unit>();
  const showPages = showPagesOf(rows);
  for (const row of rows) {
    const facts = factsOf(row.aspect);
    const evidence = evidenceOf(row, show);
    if (facts.length === 0 && !isReviewUnit(evidence)) continue;
    const named = row.contributorId !== null && row.contributorName !== null;
    // A citation whose evidence is private and whose person is not public says nothing on the page.
    if (!evidence && !named) continue;
    const key = evidence?.key ?? `person:${row.contributorId}`;
    const unit: Unit = units.get(key) ?? { creditKey: evidence?.creditKey ?? key, facts: new Set(), wholeShow: false, evidence, people: new Map(), vias: new Map() };
    for (const fact of facts) unit.facts.add(fact);
    if (row.aspect === null) unit.wholeShow = true;
    if (named) tell(unit.people, row.contributorId!, [{ text: row.contributorName!, href: publicHref("Person", row.contributorSlug) }], facts);
    const via = viaOf(row, evidence);
    if (via) tell(unit.vias, via.id, sourceParts(via, showPages.get(via.id) ?? secureUrl(via.url)), facts);
    units.set(key, unit);
  }
  return [...units.values()];
}

/** "Jane Doe", "Jane Doe and Sam Fixer", "Test Base and Jane Doe". */
function namesParts(names: CreditPart[][]): CreditPart[] {
  return names.flatMap((parts, i) => (i === 0 ? parts : [{ text: i === names.length - 1 ? " and " : ", ", href: null }, ...parts]));
}

/** The people (or the via sources) of the units that led to one of the facts, once each. With no facts given: all of them. */
function peopleOf(units: Unit[], facts: readonly Fact[] | null, which: "people" | "vias" = "people"): CreditPart[][] {
  const named = new Map<number, CreditPart[]>();
  for (const unit of units) for (const [id, one] of unit[which]) if (!facts || facts.some((fact) => one.facts.has(fact))) named.set(id, one.parts);
  return [...named.values()];
}

/**
 * The credits of one line, which is about `facts` (null: the Review line). The images of one GDSets
 * page are one credit. The GDSets page shows once: a public citation of the GDSets site is left out
 * where an image on GDSets is listed; its person, if any, keeps a credit of their own.
 */
function lineCredits(units: Unit[], facts: readonly Fact[] | null): SourceCredit[] {
  const image = units.some((unit) => unit.evidence?.kind === "gdsets");
  const groups = new Map<string, Unit[]>();
  for (const unit of units) groups.set(unit.creditKey, [...(groups.get(unit.creditKey) ?? []), unit]);
  return [...groups].flatMap(([key, group]): SourceCredit[] => {
    const people = namesParts(peopleOf(group, facts));
    const evidence = group[0].evidence;
    const alone = evidence === null || (image && evidence.kind === "source" && evidence.gdsetsSite);
    if (alone) return people.length > 0 ? [{ key, parts: [{ text: contributorCredit(""), href: null }, ...people] }] : [];
    const kinds = group.flatMap((unit) => (unit.evidence?.kind === "gdsets" ? [unit.evidence.sourceKind] : []));
    const parts = evidence.kind === "gdsets" ? [{ text: `${kindsWords(kinds)} on GDSets`, href: evidence.page }] : evidence.parts;
    // The via sources first, then the people: "BAM magazine, via JerryBase and Bill Gallagher".
    const by = namesParts([...peopleOf(group, facts, "vias"), ...peopleOf(group, facts)]);
    return [{ key, parts: by.length > 0 ? [...parts, { text: ", via ", href: null }, ...by] : parts }];
  });
}

/** The credit of the show's recordings, if any: a circulating one stands for them all. */
function recordingCredits(recordings: boolean[]): SourceCredit[] {
  if (recordings.length === 0) return [];
  const { creditKey, parts } = recordingEvidence("show", recordings.includes(true));
  return [{ key: creditKey, parts }];
}

/**
 * The lines of the Sources box, in order: Date/Venue (or Date and Venue), Time, Setlist, Review. Empty
 * when the show has no source: the page shows no box.
 */
export function buildSourcesBox(rows: CreditRow[], show: SourcesBoxShow): SourcesBoxLine[] {
  const units = unitsOf(rows, show);
  const reviews = units.filter((unit) => isReviewUnit(unit.evidence));
  const facts = units.filter((unit) => !isReviewUnit(unit.evidence));
  const covering = (fact: Fact) => facts.filter((unit) => unit.facts.has(fact));
  const lines: SourcesBoxLine[] = [];
  const add = (label: SourcesBoxLabel, credits: SourceCredit[]) => {
    if (credits.length > 0) lines.push({ label, credits });
  };

  const full = facts.filter((unit) => unit.facts.has("date") && unit.facts.has("venue"));
  if (full.length > 0) {
    // Extra evidence for a part of the line is not listed; a person who gave a part is.
    const timeLine = show.hasTime && !full.some((unit) => unit.facts.has("time"));
    const about: Fact[] = timeLine || !show.hasTime ? ["date", "venue"] : ["date", "venue", "time"];
    add("Date/Venue", lineCredits(facts.filter((unit) => full.includes(unit) || peopleOf([unit], about).length > 0), about));
    if (timeLine) add("Time", lineCredits(covering("time"), ["time"]));
  } else {
    add("Date", lineCredits(covering("date"), ["date"]));
    add("Venue", lineCredits(covering("venue"), ["venue"]));
    if (show.hasTime) add("Time", lineCredits(covering("time"), ["time"]));
  }

  if (show.hasSetlist) {
    const cited = covering("setlist");
    // A listed recording is the setlist's source with no citation; a citation names the source when the setlist came from elsewhere (item 200 d).
    const recordings = cited.some((unit) => unit.evidence !== null) ? [] : recordingCredits(show.recordings);
    add("Setlist", [...recordings, ...lineCredits(cited, ["setlist"])]);
  }
  add("Review", lineCredits(reviews, null));

  return oneSourceForAll(lines, facts) ?? lines;
}

/**
 * One line with no label when one source gave the whole show (a citation with no aspect) and
 * nothing else is listed ("JerryBase"). A source cited fact by fact keeps its labels ("Date/Venue: Poster on GDSets").
 */
function oneSourceForAll(lines: SourcesBoxLine[], units: Unit[]): SourcesBoxLine[] | null {
  const keys = new Set(lines.flatMap((line) => line.credits.map((credit) => credit.key)));
  if (keys.size !== 1) return null;
  const unit = units.find((one) => keys.has(one.creditKey));
  return unit?.wholeShow ? [{ label: null, credits: lines[0].credits }] : null;
}

/**
 * Every web address that the box links, once each, in order (HSA-657). The link check reads it, so
 * the check and the box cannot differ. The box links a public citation's place before the source's
 * own address, and the GDSets page of a private image; it never links a private source's own address.
 * A link to a page of this site is not a web address and is left out.
 */
export function sourcesBoxAddresses(lines: SourcesBoxLine[]): string[] {
  const hrefs = lines.flatMap((line) => line.credits.flatMap((credit) => credit.parts.flatMap((part) => (part.href ? [part.href] : []))));
  return [...new Set(hrefs.filter((href) => /^https?:\/\//i.test(href)))];
}

/** The words of a credit, without its links: the JSON-LD's source list and the tests read it. */
export function creditText(credit: SourceCredit): string {
  return credit.parts.map((part) => part.text).join("");
}

/** The words of every credit in the box, once each, in order: the source list of the show's JSON-LD. */
export function sourcesBoxNames(lines: SourcesBoxLine[]): string[] {
  return [...new Set(lines.flatMap((line) => line.credits.map(creditText)))];
}
