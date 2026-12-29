import type { ReactNode } from "react";
import type { PublicPerformance, PublicPerformances } from "@/lib/data/public/work-types";
import { GAP_NOTE, NO_PERFORMANCE_LINE, PERFORMANCES_TITLE, SIDE_WORDS, SONG_KEY_FACTS, countLabel, longestGapLabel, onePerformanceHeading, showsText } from "@/lib/data/wording";
import { bandThemeClass } from "@/lib/band-theme";
import { entrySize } from "@/lib/records/entry-size";
import { island } from "@/components/ui/island";
import { ListSection } from "@/components/ui/list/list-section";
import { RecordName } from "@/components/ui/list/record-name";
import { ShowDateLink } from "@/components/ui/list/show-date";
import { PlaceLineLink } from "@/components/ui/list/venue-line";
import type { FactTile } from "@/components/ui/record/fact-tiles";
import { FeatureBlock } from "@/components/ui/record/feature-block";
import { SectionHeading } from "@/components/ui/section-heading";
import { SMALL_LINK } from "@/components/ui/styles";
import Link from "next/link";
import { setOf, shownPerformanceKeys } from "./performance-columns";
import { PerformanceTable } from "./performance-table";

/** The performances table: an island on the plain public server (HSA-609), so it sorts in the page. */
const Table = island("performance-table", PerformanceTable);

/** The id of the performances section: the no-script sort form comes back to it. */
const PERFORMANCES_ANCHOR = "performances-section";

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
 * Every time the song was played, by the size rule (`entrySize`, HSA-664): none, the existing
 * empty line; one, the feature block; two or more, the table of every instance, the counted plays
 * and the rows that do not count (fragments, quotes, teases, soundchecks, aborted starts, a studio
 * session). A row that does not count is muted and says its kind in a small label by its date.
 * Every column sorts in the browser (`PerformanceTable`, HSA-557); a column with no value in any
 * row is left out, and the short line on the gap shows only with the Gap column.
 */
export function Performances({ plays }: { plays: PublicPerformances }) {
  const size = entrySize(plays.rows.length);
  if (size === "one") return <OnePerformance row={plays.rows[0]} />;
  const hasGap = shownPerformanceKeys(plays.rows).includes("gap");
  return (
    <ListSection
      id={PERFORMANCES_ANCHOR}
      title={PERFORMANCES_TITLE}
      total={plays.rows.length}
      empty={NO_PERFORMANCE_LINE}
      aside={hasGap ? GAP_NOTE : undefined}
      table={<Table rows={plays.rows} anchor={PERFORMANCES_ANCHOR} />}
    />
  );
}
