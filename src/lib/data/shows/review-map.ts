import { describeRecord, segmentLabel, setLabel } from "@/lib/changes/labels";
import { typeOfKind } from "@/lib/data/changes/describe";
import { adminHref, lyricsHref } from "@/lib/record-links";
import { pathFor } from "@/lib/data/addresses/paths";
import { showRowHref } from "@/lib/drafts/joined";
import { adminShowName } from "@/lib/data/labels";
import { mainPlaceNameOf, type PlaceWithNames } from "@/lib/data/labels/main-place-name";
import {
  capitalize,
  certaintyNote,
  certaintyWords,
  cutWords,
  deliveryWords,
  enumWords,
  extentWords,
  joinMark,
  recordingName,
  shortDate,
} from "@/lib/data/wording";
import type { OriginLookup } from "./review-origin";
import type { CitationRow, NoteRow, ReferenceRow, SegmentRow, SetRow, ShowRow } from "./review-queries";
import type {
  ReviewAttachments,
  ReviewCitation,
  ReviewLine,
  ReviewNote,
  ReviewReference,
  ReviewSegment,
} from "./review-types";

type DateRow = Parameters<typeof shortDate>[0];
/** The main name of a place (item 194), which is the default name for a show. */
export function placeNameOf(place: PlaceWithNames | null): string | null {
  return mainPlaceNameOf(place);
}


type OwnerSet = { position: number; showId: number; show: DateRow & { band: { name: string } | null } };

/** Where an entry with no name of its own sits: its row, set, show date and band, for example "Invented Song, set 1, 1980-11-14, Test Band". */
function ownerWords(owner: { show?: OwnerSet["show"] | null; set?: OwnerSet | null; segment?: { summary: string | null; work: { title: string } | null; set: OwnerSet } | null; band?: { name: string } | null }, pageShowId?: number): { words: string; showId: number | null } {
  const set = owner.segment?.set ?? owner.set ?? null;
  const show = set?.show ?? owner.show ?? null;
  const showId = set?.showId ?? null;
  const own = showId !== null && showId === pageShowId;
  const row = owner.segment ? segmentLabel(owner.segment.work?.title ?? null, null, { summary: owner.segment.summary }) : null;
  const parts = [row, set ? `set ${set.position}` : null, show && !own ? shortDate(show) : null, show && !own ? show.band?.name : null, owner.band && !show ? `band ${owner.band.name}` : null];
  return { words: parts.filter(Boolean).join(", "), showId };
}

/**
 * A row with no name of its own, named through its owner with a link to it (HSA-402): a credit, a
 * usual singer, a suite link or a source link by its work; a basis, a place in the words or a line of
 * a variant by its version or variant, on the lyric page; a row of a segment by that row in its show;
 * a bill entry by its show. Null for any other kind.
 */
function ownedTarget(to: NamedRecord, dateIn: (showId: number, show: DateRow) => string | null): { name: string; href: string | null } | null {
  const kind = capitalize(enumWords(to.kind).toLowerCase());
  const ofWork = (title: string, id: number | null) => ({ name: `${kind} of work "${title}"`, href: id !== null ? adminHref("Work", id) : null });
  const row = to.portionEntry ?? to.segmentVariant ?? to.rendition ?? to.appearance;
  if (row) {
    const { set, work, summary } = row.segment;
    return { name: `${kind} of ${segmentLabel(work?.title ?? null, dateIn(set.showId, set.show), { summary })}`, href: showRowHref(set.showId, `seg-${row.segmentId}`) };
  }
  if (to.credit) {
    const c = to.credit;
    if (c.work) return ofWork(c.work.title, c.workId);
    const inner = c.version ? { what: "version", name: c.version.name, workId: c.version.workId } : c.passage ? { what: "passage", name: c.passage.label, workId: c.passage.workId } : null;
    return inner ? { name: `${kind} of ${inner.what} "${inner.name}"`, href: lyricsHref(inner.workId) } : null;
  }
  if (to.workSinger) return ofWork(to.workSinger.work.title, to.workSinger.workId);
  if (to.suitePart) return ofWork(to.suitePart.suiteWork.title, to.suitePart.suiteWorkId);
  if (to.sourceWork) return { name: `${kind} of source "${to.sourceWork.source.title}" to work "${to.sourceWork.work.title}"`, href: adminHref("Work", to.sourceWork.workId) };
  const version = to.versionBasis?.version ?? to.versionPassage?.version;
  if (version) return { name: `${kind} of version "${version.name}"`, href: lyricsHref(version.workId) };
  if (to.variantPassage) return { name: `${kind} of variant "${to.variantPassage.variant.name}"`, href: lyricsHref(to.variantPassage.variant.version.workId) };
  if (to.billEntry) return { name: `${kind} of ${adminShowName(to.billEntry.show)}`, href: `/admin/shows/${to.billEntry.showId}` };
  return null;
}

/** A record as `TARGET_SELECT` reads it. `MENTION_TARGET_SELECT` adds the record a mention is on, which may be a mention too. */
export type NamedRecord = ReferenceRow["to"] & { reference?: { from: NamedRecord } | null };

/** The target of a reference by name, with the admin page when it has one. */
export function describeTarget(to: NamedRecord, pageShowId?: number): { name: string; href: string | null } {
  // A mention has no name of its own: it reads through the record it is on, with that record's link (HSA-402).
  // A mention can be on a mention, so this recurses as far as the select read.
  if (to.reference) {
    const on = describeTarget(to.reference.from, pageShowId);
    return { name: `mention on ${on.name}`, href: on.href };
  }
  if (to.show) return { name: adminShowName(to.show),href: `/admin/shows/${to.id}` };
  // A set or segment of the page's own show leaves the show's date out: the page header says it.
  const dateIn = (showId: number, show: DateRow) => (showId === pageShowId ? null : shortDate(show));
  if (to.set) {
    const name = setLabel({ position: to.set.position }, dateIn(to.set.showId, to.set.show)) ?? "Set";
    return { name, href: `/admin/shows/${to.set.showId}#set-${to.id}` };
  }
  if (to.segment) {
    const { set, work, summary } = to.segment;
    const name = segmentLabel(work?.title ?? null, dateIn(set.showId, set.show), { summary });
    return { name, href: showRowHref(set.showId, `seg-${to.id}`) };
  }
  // A work, person, band, place or source links to its admin page (HSA-186, HSA-402); the ID of the shared record is its own.
  const linked = to.work ? "Work" : to.person ? "Person" : to.band ? "Band" : to.place ? "Place" : to.source ? "Source" : null;
  const named =
    to.work?.title ??
    to.person?.name ??
    to.band?.name ??
    placeNameOf(to.place) ??
    to.placeName?.name ??
    to.source?.title ??
    (to.recording
      ? capitalize(recordingName(to.recording.recordingType?.name ?? null, to.recording.showId === pageShowId ? "of this show" : `of the show on ${shortDate(to.recording.show)}`))
      : null) ??
    to.subject?.name ??
    to.guidePage?.title ??
    to.version?.name ??
    to.period?.name ??
    to.variant?.name ??
    to.passage?.label;
  // A version, variant or passage has no page of its own: it links to the lyric page of its work (HSA-402).
  const lyricsWork = to.version?.workId ?? to.passage?.workId ?? to.variant?.version.workId ?? null;
  if (named) {
    // A name with no page of its own links to its owner: its place, its band, its show (HSA-402). A subject has no admin page.
    const owner = to.placeName ? adminHref("Place", to.placeName.placeId) : to.period?.bandId != null ? adminHref("Band", to.period.bandId) : to.recording ? `/admin/shows/${to.recording.showId}` : to.guidePage ? pathFor("GuidePage", to.guidePage.slug) : null;
    return { name: `${enumWords(to.kind)} "${named}"`, href: linked ? adminHref(linked, to.id) : lyricsWork !== null ? lyricsHref(lyricsWork) : owner };
  }
  // A lineup or vocal entry reads through its owner: person, then row, set, show date and band (HSA-393).
  const entry = to.lineupEntry ?? to.vocalEntry;
  if (entry) {
    const owner = ownerWords(to.lineupEntry ?? { segment: to.vocalEntry?.segment }, pageShowId);
    const who = entry.person?.name;
    const label = to.lineupEntry ? "Lineup entry" : "Vocal entry";
    const showId = to.lineupEntry?.showId ?? owner.showId;
    // A member entry of a band has no show: it links to the band.
    const bandId = to.lineupEntry?.bandId ?? null;
    return { name: `${label}${who ? ` "${who}"` : ""}${owner.words ? ` of ${owner.words}` : ""}`, href: showId !== null ? `/admin/shows/${showId}` : bandId !== null ? adminHref("Band", bandId) : null };
  }
  const owned = ownedTarget(to, dateIn);
  if (owned) return owned;
  // A kind with no name field reads by the shared label helper: its type and ID.
  return { name: describeRecord(typeOfKind(to.kind) ?? enumWords(to.kind), { id: to.id }), href: null };
}

export interface Maps {
  /** The show of the page. */
  showId: number;
  /** How many recordings the show has: a citation names its recording only when there are several. */
  ownRecordings: number;
  origin: OriginLookup;
  references: Map<number, ReferenceRow[]>;
  citations: Map<number, CitationRow[]>;
  notes: Map<number, NoteRow[]>;
}

export function groupBy<T>(items: T[], key: (item: T) => number): Map<number, T[]> {
  const out = new Map<number, T[]>();
  for (const item of items) {
    const k = key(item);
    out.set(k, [...(out.get(k) ?? []), item]);
  }
  return out;
}

function mapReference(row: ReferenceRow, maps: Maps): ReviewReference {
  const target = describeTarget(row.to, maps.showId);
  return {
    key: `reference-${row.id}`,
    kind: row.referenceKind.name,
    target: target.name,
    href: target.href,
    certainty: certaintyWords(row.certainty),
    note: row.note,
    origin: maps.origin("Reference", row.id),
  };
}

function mapCitation(row: CitationRow, maps: Maps): ReviewCitation {
  // A recording of this same show reads short: only what is specific (its time on the tape).
  const own = row.recording && row.recording.showId === maps.showId ? row.recording : null;
  let by: string;
  let place = row.place;
  if (own) {
    const type = maps.ownRecordings > 1 ? own.recordingType?.name : undefined;
    by = `This show's ${type ? `${type} ` : ""}recording${place ? `, ${place}` : ""}`;
    place = null;
  } else if (row.source) by = `Source "${row.source.title}"`;
  else if (row.recording) by = capitalize(recordingName(row.recording.recordingType?.name ?? null, `of the show on ${shortDate(row.recording.show)}`));
  else if (row.contributor) by = `Contributor ${row.contributor.name}`;
  else by = "Unnamed evidence";
  return {
    key: `citation-${row.id}`,
    by,
    aspect: row.aspect ? enumWords(row.aspect) : null,
    place,
    note: row.note,
    excerpt: row.excerpt,
    origin: maps.origin("Citation", row.id),
  };
}

function mapNote(row: NoteRow, maps: Maps): ReviewNote {
  return { key: `note-${row.note.id}`, body: row.note.body, isPublic: row.note.isPublic, origin: maps.origin("Note", row.note.id) };
}

export function attachmentsOf(entityId: number, maps: Maps): ReviewAttachments {
  return {
    references: (maps.references.get(entityId) ?? []).map((row) => mapReference(row, maps)),
    citations: (maps.citations.get(entityId) ?? []).map((row) => mapCitation(row, maps)),
    notes: (maps.notes.get(entityId) ?? []).map((row) => mapNote(row, maps)),
  };
}

type LineupRow = ShowRow["lineup"][number];

export function lineupLines(rows: LineupRow[], origin: OriginLookup): ReviewLine[] {
  return rows.map((row) => {
    const notes = [
      row.instruments.map((i) => i.instrument.name).join(", "),
      row.absent ? "absent" : "",
      row.sings ? "sings" : "",
      row.memberOverride ? `marked as ${row.memberOverride.toLowerCase()} by hand` : "",
    ].filter(Boolean);
    return {
      key: `lineup-${row.id}`,
      text: `${row.person.name}${certaintyNote(row.certainty)}${notes.length ? `: ${notes.join("; ")}` : ""}`,
      origin: origin("LineupEntry", row.id),
      link: { text: row.person.name, href: adminHref("Person", row.personId) ?? "" },
    };
  });
}

function vocalLines(row: SegmentRow, origin: OriginLookup): ReviewLine[] {
  return row.vocals.map((vocal) => {
    const parts = [
      `${vocal.person?.name ?? "Unknown singer"}, ${vocal.role.toLowerCase()}`,
      deliveryWords(vocal.delivery),
      vocal.passage?.label,
      vocal.scopeNote,
    ].filter(Boolean);
    const href = vocal.person && vocal.personId !== null ? adminHref("Person", vocal.personId) : null;
    return {
      key: `vocal-${vocal.id}`,
      text: parts.join("; "),
      origin: origin("VocalEntry", vocal.id),
      ...(href && vocal.person ? { link: { text: vocal.person.name, href } } : {}),
    };
  });
}

function workTitle(row: SegmentRow): string {
  if (row.work) return `${row.work.title}${certaintyNote(row.workCertainty)}`;
  if (row.delivery === "SPOKEN") return "Talk";
  if (row.delivery === "RECORDING_PLAYED") return "Recording played";
  return "Unknown song";
}

function mapSegment(row: SegmentRow, number: string, maps: Maps): ReviewSegment {
  return {
    id: row.id,
    rev: row.rev,
    number,
    origin: maps.origin("Segment", row.id),
    work: workTitle(row),
    workHref: row.work && row.workId !== null ? adminHref("Work", row.workId) : null,
    delivery: deliveryWords(row.delivery),
    wordsFrom: row.wordsFromWork ? `${row.wordsFromWork.title}${certaintyNote(row.wordsFromCertainty)}` : null,
    wordsFromHref: row.wordsFromWorkId !== null ? adminHref("Work", row.wordsFromWorkId) : null,
    tuneFrom: row.tuneFromWork ? `${row.tuneFromWork.title}${certaintyNote(row.tuneFromCertainty)}` : null,
    tuneFromHref: row.tuneFromWorkId !== null ? adminHref("Work", row.tuneFromWorkId) : null,
    extent: extentWords(row.extent),
    portionNote: row.portionNote,
    cuts: cutWords(row),
    deliveredBy: row.deliveredBy ? `${row.deliveredBy.name}${certaintyNote(row.deliveredByCertainty)}` : null,
    deliveredByHref: row.deliveredById !== null ? adminHref("Person", row.deliveredById) : null,
    joinMark: joinMark(row.joinsNext),
    summary: row.summary,
    wordsAsHeard: row.wordsAsHeard,
    wordsPublic: row.wordsPublic,
    vocals: vocalLines(row, maps.origin),
    lineup: lineupLines(row.lineup, maps.origin),
    attachments: attachmentsOf(row.id, maps),
  };
}

/** The segments of one set in stored order, numbered 1, 2, 3 (a set is a flat list, item 148). */
export function mapSegments(rows: SegmentRow[], maps: Maps): ReviewSegment[] {
  return rows.map((row, index) => mapSegment(row, String(index + 1), maps));
}

export function setTypeName(set: SetRow): string {
  return set.setType.displayName || set.setType.name;
}
