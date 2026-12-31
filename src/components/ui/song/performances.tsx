import type { ReactNode } from "react";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { NO_PERFORMANCE_LINE, PERFORMANCES_TITLE, SIDE_WORDS, SONG_KEY_FACTS, countLabel, gapCellText, longestGapLabel, mutedRowLabel, onePerformanceHeading, showsText } from "@/lib/data/wording";
import { bandThemeClass } from "@/lib/band-theme";
import type { BandView } from "@/lib/bands/band-views";
import { publicHref } from "@/lib/record-links";
import { entrySize } from "@/lib/records/entry-size";
import { songPagesMarkStyle } from "@/lib/shows/link-filters";
import type { RecordFilters } from "@/lib/shows/record-bars";
import type { DateNote } from "@/components/ui/list/date-list";
import { FilteredDates, FullSetlists } from "@/components/ui/list/full-setlists";
import { RecordName } from "@/components/ui/list/record-name";
import { ViewTabs } from "@/components/ui/record/view-tabs";
import { ShowDateLink } from "@/components/ui/list/show-date";
import { PlaceLineLink } from "@/components/ui/list/venue-line";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { FeatureBlock } from "@/components/ui/record/feature-block";
import { SectionHeading } from "@/components/ui/section-heading";
import { SMALL_LINK } from "@/components/ui/styles";
import Link from "next/link";
import { setOf } from "./performance-columns";

/** The id of the performances section. */
const PERFORMANCES_ANCHOR = "performances-section";

/** The tabs' names on a song page: the list of dates is "Performances" (drawing `Ripple`). */
const SONG_VIEW_LABELS: Record<BandView, string> = { dates: PERFORMANCES_TITLE, setlists: "Full setlists" };

/**
 * The key facts of a song page with six or more rows (the size rule `many`, HSA-664), from the
 * counting module: the documented performances as a bare figure, the first and the last, and the
 * longest gap with its unit and its years. A song with one counted performance has one "only"
 * fact in place of first and last, and no gap. A longest gap of 0 shows has no fact. A page with
 * fewer rows, or with no counted performance, has no key facts: the one total stays the table's.
 */
export function songKeyFacts(plays: PublicPerformances): FactTile[] {
  if (entrySize(plays.rows.length) !== "many" || plays.total === 0 || !plays.first || !plays.last) return [];
  const tiles: FactTile[] = [{ label: countLabel(SONG_KEY_FACTS.played, plays.total), value: String(plays.total) }];
  if (plays.total === 1) tiles.push({ label: SONG_KEY_FACTS.only, value: <ShowDateLink show={plays.first} /> });
  else tiles.push({ label: SONG_KEY_FACTS.first, value: <ShowDateLink show={plays.first} /> }, { label: SONG_KEY_FACTS.last, value: <ShowDateLink show={plays.last} /> });
  if (plays.longestGap && plays.longestGap.gap > 0) {
    tiles.push({ label: longestGapLabel(plays.longestGap.from.date.dateYear, plays.longestGap.show.date.dateYear), value: showsText(plays.longestGap.gap) });
  }
  return tiles;
}

/** A song next to the one row: a link to its page when it has one, else its title. */
function SideName({ side }: { side: NonNullable<PublicPerformance["before"]> }) {
  return side.href ? (
    <Link href={side.href} className={SMALL_LINK}>
      {side.title}
    </Link>
  ) : (
    <>{side.title}</>
  );
}

/** "between A and B", "after A", "before B"; null with no song on either side. */
function sidesLine(row: PublicPerformance): ReactNode {
  const { before, after } = row;
  if (before && after) {
    return (
      <>
        {SIDE_WORDS.between} <SideName side={before} /> {SIDE_WORDS.and} <SideName side={after} />
      </>
    );
  }
  if (before) {
    return (
      <>
        {SIDE_WORDS.after} <SideName side={before} />
      </>
    );
  }
  if (after) {
    return (
      <>
        {SIDE_WORDS.before} <SideName side={after} />
      </>
    );
  }
  return null;
}

/** The set's name inside a line: "set 1", "encore". */
const setInLine = (set: string) => `${set.charAt(0).toLowerCase()}${set.slice(1)}`;

/**
 * The one row of a song page (the size rule `one`): the feature block, under the heading
 * "Performed once" for a counted performance, else its kind ("Studio session only"). Its lines:
 * the venue and town, then the band, the set and the songs before and after. No key facts.
 */
function OnePerformance({ row }: { row: PublicPerformance }) {
  const set = setOf(row);
  // A row that is only a studio session or the like names no songs on each side.
  const sides = row.showKind ? null : sidesLine(row);
  const band = row.band ? (
    <span className="font-semibold text-band-ink">
      <RecordName kind="Band" name={row.band.name} slug={row.band.slug} small />
    </span>
  ) : null;
  const parts: ReactNode[] = [band, set ? setInLine(set) : null, sides].filter((part) => part !== null);
  const lines: ReactNode[] = [];
  if (row.show.placeLine.length > 0) lines.push(<PlaceLineLink line={row.show.placeLine} certainty={row.show.placeCertainty} />);
  if (parts.length > 0) {
    lines.push(
      <>
        {parts.map((part, i) => (
          <span key={i}>
            {i > 0 && ", "}
            {part}
          </span>
        ))}
      </>,
    );
  }
  return (
    <section aria-labelledby="performances-heading" id={PERFORMANCES_ANCHOR} className="w-md">
      <SectionHeading id="performances-heading" look="band">
        {onePerformanceHeading(row)}
      </SectionHeading>
      <FeatureBlock show={row.show} theme={bandThemeClass(row.showBand)} lines={lines} />
    </section>
  );
}

/**
 * What the list of dates says by each show of a song (`DateNote`, HSA-677): the gap of its counted
 * row at the right, and the kind of a row that does not count ("fragment") after the date. A show
 * whose type does not count (a studio session) says its type after the band, so not here too.
 */
export function songDateNote(rows: readonly PublicPerformance[]): DateNote {
  const played = new Map<number, PublicPerformance>();
  const other = new Map<number, PublicPerformance>();
  for (const row of rows) {
    const into = row.kind === "played" ? played : other;
    if (!into.has(row.show.id)) into.set(row.show.id, row);
  }
  return (card) => {
    const counted = played.get(card.id);
    if (counted) return { gap: counted.gap === null ? null : gapCellText(counted.gap), words: null };
    const row = other.get(card.id);
    return { gap: null, words: row && !row.showKind ? mutedRowLabel(row) : null };
  };
}

/** The tabs of a song page with many rows (drawing `Ripple`): "Performances" and "Full setlists", each a plain link to its own address. */
export function SongViewTabs({ slug, view }: { slug: string; view: BandView }) {
  return <ViewTabs path={publicHref("Work", slug) ?? "/songs"} view={view} labels={SONG_VIEW_LABELS} />;
}

/**
 * Every time the song was played, by the size rule (`entrySize`, HSA-664, HSA-677): none, the
 * empty line; one, the feature block; a few, the shows with their setlists, the song marked in
 * each. Many: with the tab "Performances", the list of dates (`DateList`) with the gap at the right;
 * with "Full setlists", the shows with their setlists. Both have the filter row (`songBar`). A
 * row that does not count (a fragment, a quote, a soundcheck, a studio session) says its kind.
 */
export function Performances({ slug, plays, view, filters }: { slug: string; plays: PublicPerformances; view: BandView; filters: RecordFilters | null }) {
  const size = entrySize(plays.rows.length);
  if (size === "none") {
    return (
      <section aria-labelledby="performances-heading" id={PERFORMANCES_ANCHOR}>
        <SectionHeading id="performances-heading" look="band">
          {PERFORMANCES_TITLE}
        </SectionHeading>
        <p className="text-body">{NO_PERFORMANCE_LINE}</p>
      </section>
    );
  }
  if (size === "one") return <OnePerformance row={plays.rows[0]} />;
  // The song is marked in each setlist. Plain server CSS: it holds with JavaScript off too.
  const mark = songPagesMarkStyle([publicHref("Work", slug) ?? ""]);
  return (
    <section id={PERFORMANCES_ANCHOR} aria-label={PERFORMANCES_TITLE} className="flex w-full flex-col">
      {mark && <style dangerouslySetInnerHTML={{ __html: mark }} />}
      {size === "many" && view === "dates" && filters ? (
        <FilteredDates shows={plays.shows} filters={filters} note={songDateNote(plays.rows)} id="song-years" />
      ) : (
        <FullSetlists shows={plays.shows} filters={filters} ofOneBand={false} />
      )}
    </section>
  );
}
