import type { ReactNode } from "react";
import type { PublicPerformance, PublicPerformances, PublicShowLabel, PublicWorkShows } from "@/lib/data/public/work-types";
import { LIST_FACT_LABELS, NO_PERFORMANCE_LINE, PERFORMANCES_TITLE, SIDE_WORDS, SONG_FACT_LABELS, countLabel, mutedRowLabel, onePerformanceHeading, publicDateMark, showsText, uncountedRowsText, yearSpanText } from "@/lib/data/wording";
import { bandThemeClass } from "@/lib/band-theme";
import { BAND_VIEW_LABELS, type BandView } from "@/lib/bands/band-views";
import { publicHref } from "@/lib/record-links";
import { entrySize } from "@/lib/records/entry-size";
import { songPageMarkStyle } from "@/lib/shows/link-filters";
import type { RecordFilters } from "@/lib/shows/record-bars";
import { listFacts, type ShowFlags } from "@/lib/shows/show-filters";
import { setlistTiles } from "@/components/ui/list/list-facts";
import type { DateNote } from "@/components/ui/list/date-list";
import { FilteredDates, FullSetlists } from "@/components/ui/list/full-setlists";
import { RecordName } from "@/components/ui/list/record-name";
import { ViewTabs } from "@/components/ui/record/view-tabs";
import { UncertainMark } from "@/components/ui/uncertain-mark";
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
const SONG_VIEW_LABELS: Record<BandView, string> = { ...BAND_VIEW_LABELS, dates: PERFORMANCES_TITLE };

/**
 * The years of the counted performances as a key fact: "1976 ? – 2015", each end with the "?" of a
 * doubtful date. One year has the "?" only when the first and the last date are both doubtful. None
 * when no performance has a year.
 */
function yearsTile(shows: readonly PublicShowLabel[]): FactTile[] {
  const dated = shows.filter((show) => show.date.dateYear !== null);
  const [start, end] = [dated[0], dated.at(-1)];
  const [first, last] = [start?.date.dateYear ?? null, end?.date.dateYear ?? null];
  if (!start || !end || first === null || last === null) return [];
  const [from, to] = [start, end].map((show) => publicDateMark(show.date).doubt);
  const value =
    first === last || (!from && !to) ? (
      <>
        {yearSpanText(first, last)}
        <UncertainMark doubt={to && from} />
      </>
    ) : (
      <>
        {first}
        <UncertainMark doubt={from} /> – {last}
        <UncertainMark doubt={to} />
      </>
    );
  return [{ label: countLabel(LIST_FACT_LABELS.years, last - first + 1), value }];
}

/**
 * The key facts of a song page with six or more rows (the size rule `many`; drawing `Ripple`):
 * Setlists, With a recording, Years and Longest gap, all of the counted performances only
 * (data-model item 189a): Setlists is the song's count on the Songs list (`plays.total`). The rows
 * that do not count are in the list, and the line under the filter row says so
 * (`uncountedRowsText`). A longest gap of 0 shows has no fact. A page with fewer rows, or with no
 * counted performance, has no key facts. `flags` is the facts of the page's shows.
 */
export function songKeyFacts(plays: PublicPerformances, flags: readonly ShowFlags[]): FactTile[] {
  if (entrySize(plays.rows.length) !== "many" || plays.total === 0) return [];
  const counted = plays.rows.filter((row) => row.kind === "played").map((row) => row.show);
  const ids = new Set(counted.map((show) => show.id));
  const { recordings } = listFacts(flags.filter((flag) => ids.has(flag.id)));
  const gap = plays.longestGap?.gap ?? 0;
  return [
    ...setlistTiles({ setlists: plays.total, recordings }),
    ...yearsTile(counted),
    ...(gap > 0 ? [{ label: SONG_FACT_LABELS.gap, value: showsText(gap) }] : []),
  ];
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
 * whose type does not count (a studio session) says its type after the band, so not here too. The
 * read gives one row for each show: the counted one when it has both.
 */
export function songDateNote(rows: readonly PublicPerformance[]): DateNote {
  const byShow = new Map(rows.map((row) => [row.show.id, row]));
  return (card) => {
    const row = byShow.get(card.id);
    if (!row) return { gap: null, words: null };
    return { gap: row.gap === null ? null : String(row.gap), words: row.showKind ? null : mutedRowLabel(row) };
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
 * row that does not count (a fragment, a quote, a soundcheck, a studio session) says its kind, and
 * one line under the filter row says how many they are. `shows` is empty for no row or one row.
 */
export function Performances({ slug, plays, shows, view, filters }: { slug: string; plays: PublicPerformances; shows: PublicWorkShows; view: BandView; filters: RecordFilters | null }) {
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
  const countNote = size === "many" ? uncountedRowsText(plays.total, plays.rows.filter((row) => row.kind !== "played").map((row) => row.kind)) : null;
  const dates = size === "many" && view === "dates" && filters;
  return (
    <section id={PERFORMANCES_ANCHOR} aria-label={PERFORMANCES_TITLE} className="flex w-full flex-col">
      {dates ? (
        <FilteredDates shows={shows} filters={filters} note={songDateNote(plays.rows)} countNote={countNote} id="song-years" />
      ) : (
        <FullSetlists shows={shows} filters={filters} ofOneBand={false} countNote={countNote} mark={songPageMarkStyle(publicHref("Work", slug) ?? "")} />
      )}
    </section>
  );
}
