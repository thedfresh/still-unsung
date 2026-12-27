import type { ShowLabelFacts } from "@/lib/data/labels/show-label";
import { publicMarkField } from "@/lib/data/visibility";
import type { CardSetRow } from "@/lib/data/public/show-card-queries";
import type { SegmentQuote } from "@/lib/data/public/show-details";
import type { LineupRow } from "@/lib/data/public/show-more-queries";
import type { PublicNoteRow, PublicSegmentRow, SegmentStructureRow } from "@/lib/data/public/show-queries";
import { byKey, type SetsShow } from "@/lib/data/public/show-sets";
import type { PublicCertainty, PublicDateParts } from "@/lib/data/public/show-types";
import type { CardLineupSql, CardNoteSql, CardQuoteSql, CardSegmentSql, CardSetSql, CardShowSql, CardVocalSql, CardWorkSql } from "./queries";

/**
 * The flat rows of the card queries in the shapes the show page's builders read (`buildShowSets`,
 * `showLabelsFor`), so the cards go through the same rules and wording. No rule is decided here:
 * each function only moves columns. A field no card draws is not read; it gets the value that draws
 * nothing (`NOT_ON_A_CARD`).
 */

/** The entity mark a builder reads, from a flag the query worked out (`visibleSql`). */
const flag = (shown: boolean) => ({ entity: publicMarkField(shown) });

/** The show's label facts: its date, time and place, for `showLabelsFor`. The place carries its main public name only (`mainNameSql`). */
export function labelFactsOf(row: CardShowSql): ShowLabelFacts {
  const place = row.placeId === null ? null : { ...flag(row.placeShown), slug: row.placeSlug, mainNameId: null, names: row.placeMainName === null ? [] : [{ id: row.placeId, name: row.placeMainName }] };
  return {
    id: row.id,
    slug: row.slug,
    placeId: row.placeId,
    placeNameId: row.placeNameId,
    placeName: row.placeNameId === null ? null : { name: row.placeNameName ?? "", ...flag(row.placeNameName !== null) },
    place,
    placeCertainty: row.placeCertainty as PublicCertainty,
    ...dateOf(row),
    timeLabel: row.timeLabel,
    scheduledTime: row.scheduledSeconds === null ? null : new Date(row.scheduledSeconds * 1000),
    scheduledTimeCertainty: row.scheduledTimeCertainty,
  };
}

/** The date parts of a show row. */
export function dateOf(row: CardShowSql): PublicDateParts {
  const { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten } = row;
  return { dateYear, dateMonth, dateDay, dateEndYear, dateEndMonth, dateEndDay, dateAsWritten, dateCertainty: row.dateCertainty as PublicCertainty };
}

/** The show's own fields the sets are built from. A band that is not public was not read: none. */
export function setsShowOf(row: CardShowSql): SetsShow & { band: (NonNullable<SetsShow["band"]> & { slug: string | null }) | null } {
  const band = row.bandId === null ? null : { id: row.bandId, name: row.bandName ?? "", slug: row.bandSlug, isHunterBand: row.bandIsHunter ?? false, ...flag(true) };
  return { id: row.id, date: dateOf(row), band };
}

export function setRowOf(row: CardSetSql): CardSetRow {
  return {
    id: row.id,
    showId: row.showId,
    setType: { name: row.typeName, displayName: row.typeDisplayName },
    band: row.bandId === null ? null : { id: row.bandId, name: row.bandName ?? "", isHunterBand: row.bandIsHunter ?? false, ...flag(true) },
    incompleteReason: row.incompleteReason === null ? null : { name: row.incompleteReason },
  };
}

export function structureRowOf(row: CardSegmentSql): SegmentStructureRow {
  return { id: row.id, setId: row.setId, joinsNext: row.joinsNext as SegmentStructureRow["joinsNext"], ...flag(row.shown) };
}

type Vocal = PublicSegmentRow["vocals"][number];

function vocalOf(row: CardVocalSql): Vocal {
  // The key comes with the person (a joined row); no person, no key.
  const person = row.personKey === null ? null : { name: row.personName ?? "", slug: row.personSlug, key: row.personKey, ...flag(row.personShown) };
  return { id: row.id, role: row.role as Vocal["role"], personId: row.personId, passageId: row.passageId, scopeNote: row.scopeNote, person, passage: null };
}

/**
 * What the segment page reads and a card never draws: the summary and the flag of stage talk, who
 * delivered it, and the gaps in the recording (the Verbose view). A vocal entry's passage words likewise.
 */
const NOT_ON_A_CARD = { summary: null, onShowPage: false, hasGaps: false, deliveredBy: null, deliveredByCertainty: "CONFIRMED" } as const;

type SegmentWork = NonNullable<PublicSegmentRow["work"]>;

/**
 * Each work the segments name, in the shape a segment row holds, by ID: built once per work, not
 * once per segment (HSA-622). A private work has no default singers (`cardWorksSql`).
 */
export function segmentWorksOf(works: readonly CardWorkSql[]): Map<number, SegmentWork> {
  return new Map(
    works.map((row) => [
      row.id,
      {
        id: row.id,
        title: row.title ?? "",
        slug: row.slug,
        defaultDelivery: row.defaultDelivery as SegmentWork["defaultDelivery"],
        defaultSingers: row.singers.map((personId) => ({ personId })),
        workKind: { tickedByDefault: row.counts ?? false },
        ...flag(row.shown),
      },
    ]),
  );
}

/** The public segments, in the shape of `loadPublicSegments`, with their works (`segmentWorksOf`) and their vocal entries. */
export function segmentRowsOf(rows: readonly CardSegmentSql[], works: ReadonlyMap<number, SegmentWork>, vocals: readonly CardVocalSql[]): PublicSegmentRow[] {
  const vocalsOf = byKey(vocals, (vocal) => vocal.segmentId);
  return rows
    .filter((row) => row.shown)
    .map((row): PublicSegmentRow => {
      const work = row.workId === null ? null : (works.get(row.workId) ?? null);
      const tune = row.tuneId === null ? null : (works.get(row.tuneId) ?? null);
      return {
        id: row.id,
        setId: row.setId,
        delivery: row.delivery as PublicSegmentRow["delivery"],
        extent: row.extent as PublicSegmentRow["extent"],
        portionNote: row.portionNote,
        playedCertainty: row.playedCertainty as PublicSegmentRow["playedCertainty"],
        cutAtStart: row.cutAtStart,
        cutAtEnd: row.cutAtEnd,
        workCertainty: row.workCertainty as PublicSegmentRow["workCertainty"],
        tuneFromCertainty: row.tuneFromCertainty as PublicSegmentRow["tuneFromCertainty"],
        ...NOT_ON_A_CARD,
        work,
        tuneFromWork: tune ? { title: tune.title, entity: tune.entity } : null,
        vocals: (vocalsOf.get(row.id) ?? []).map(vocalOf),
      };
    });
}

/** The lineup rows, in the shape of `loadLineup`. A person's default instruments fill only the show's own lines, which a card does not draw. */
export function lineupRowOf(row: CardLineupSql): LineupRow {
  // The entry's own columns (IDs, dates, absent) keep their names; the person and the instruments nest.
  const { personName, personSlug, personKey, instruments: names, certainty, memberOverride, ...own } = row;
  return {
    ...own,
    certainty: certainty as LineupRow["certainty"],
    memberOverride: memberOverride as LineupRow["memberOverride"],
    person: { name: personName, slug: personSlug, key: personKey, defaultInstruments: [], ...flag(true) },
    instruments: names.map((displayName) => ({ instrument: { displayName } })),
  };
}

export function noteRowOf(row: CardNoteSql): PublicNoteRow {
  return { entityId: row.entityId, note: { id: row.id, body: row.body } };
}

/** The works each segment quotes, by segment ID, in reference order. */
export function quotesOf(rows: readonly CardQuoteSql[]): Map<number, SegmentQuote[]> {
  const out = new Map<number, SegmentQuote[]>();
  for (const row of rows) {
    const quote = { title: row.title, slug: row.slug, certainty: row.certainty as PublicCertainty };
    const list = out.get(row.fromId);
    if (list) list.push(quote);
    else out.set(row.fromId, [quote]);
  }
  return out;
}
