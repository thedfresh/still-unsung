import type { PrismaClient } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db";
import type { EditAttached, EditSegment, EditSet, ShowEditData } from "@/lib/shows/edit-types";
import { adminHref, publicHref } from "@/lib/record-links";
import { legacyParts } from "@/lib/shows/legacy-view";
import { shortDate } from "@/lib/shows/review-words";
import { JOIN } from "./review-queries";
import { isUpdatable } from "@/lib/content-access";
import { referrersOf } from "@/lib/data/changes/write-edits";
import { delegateOf, type Tx } from "@/lib/data/changes/rows";

type SegmentRow = {
  id: number;
  rev: number;
  parentId: number | null;
  sortKey: string;
  delivery: string | null;
  extent: string;
  joinsNext: string;
  portionNote: string | null;
  summary: string | null;
  workId: number | null;
  work: { title: string; defaultDelivery: string | null } | null;
  cutAtStart: boolean;
  cutAtEnd: boolean;
  hasGaps: boolean;
  portion: Array<{ id: number; rev: number; passage: { label: string } }>;
  appearances: Array<{ id: number; rev: number; passage: { label: string } }>;
  renditions: Array<{ id: number; rev: number; description: string | null; passage: { label: string } | null }>;
  vocals: Array<{ id: number; rev: number; role: string; passageId: number | null; person: { name: string } | null }>;
  lineup: Array<{ id: number; rev: number; absent: boolean; memberOverride: string | null; person: { name: string } }>;
  variants: Array<{ id: number; rev: number }>;
  /** Citations and notes of the segment: they point at its entity, so a second query reads them. */
  extra?: EditAttached[];
};

/** The lead singer set on the whole segment: a name, "unknown", or null when none is recorded. */
function leadSingerOf(vocals: SegmentRow["vocals"]): string | null {
  const lead = vocals.find((v) => v.role === "LEAD" && v.passageId === null);
  return lead ? (lead.person?.name ?? "unknown") : null;
}

/**
 * The segments of one set in reading order: a container, then its children, each level by sort
 * key. Sort keys compare as bytes, as the database does. A segment whose parent is missing from
 * the set is shown at the top level, so nothing is lost.
 */
const attachedOf = (row: SegmentRow): EditAttached[] => [
  ...row.portion.map((r): EditAttached => ({ type: "PortionEntry", id: r.id, rev: r.rev })),
  ...row.appearances.map((r): EditAttached => ({ type: "Appearance", id: r.id, rev: r.rev })),
  ...row.renditions.map((r): EditAttached => ({ type: "Rendition", id: r.id, rev: r.rev })),
  ...row.variants.map((r): EditAttached => ({ type: "SegmentVariant", id: r.id, rev: r.rev })),
  ...row.vocals.map((r): EditAttached => ({ type: "VocalEntry", id: r.id, rev: r.rev })),
  ...row.lineup.map((r): EditAttached => ({ type: "LineupEntry", id: r.id, rev: r.rev })),
  ...(row.extra ?? []),
];

export function orderSegments(rows: SegmentRow[]): EditSegment[] {
  const ids = new Set(rows.map((row) => row.id));
  const children = new Map<number | null, SegmentRow[]>();
  for (const row of rows) {
    const parent = row.parentId !== null && ids.has(row.parentId) ? row.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), row]);
  }
  const out: EditSegment[] = [];
  const walk = (parent: number | null, depth: number, prefix: string) => {
    const list = (children.get(parent) ?? []).sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : a.id - b.id));
    list.forEach((row, index) => {
      const number = `${prefix}${index + 1}`;
      out.push({
        id: row.id,
        rev: row.rev,
        parentId: row.parentId,
        sortKey: row.sortKey,
        depth,
        number,
        workId: row.workId,
        workTitle: row.work?.title ?? null,
        delivery: row.delivery,
        extent: row.extent,
        joinsNext: row.joinsNext === "RUNS_INTO",
        portionNote: row.portionNote,
        summary: row.summary,
        workDefaultDelivery: row.work?.defaultDelivery ?? null,
        cutAtStart: row.cutAtStart,
        cutAtEnd: row.cutAtEnd,
        hasGaps: row.hasGaps,
        guests: row.lineup.filter((l) => !l.absent && l.memberOverride !== "MEMBER").map((l) => l.person.name),
        leadSinger: leadSingerOf(row.vocals),
        lyrics: {
          passages: row.portion.map((p) => p.passage.label),
          motifs: row.appearances.map((a) => a.passage.label),
          newWords: row.renditions.map((r) => r.passage?.label ?? r.description ?? "new words"),
        },
        attached: attachedOf(row),
      });
      walk(row.id, depth + 1, `${number}.`);
    });
  };
  walk(null, 0, "");
  return out;
}

/** The sets in position order, each with its segments in reading order. */
function buildSets(
  sets: Array<{
    id: number;
    rev: number;
    position: number;
    setTypeId: number;
    incompleteReasonId: number | null;
    band: { id: number; name: string } | null;
    setType: { name: string; displayName: string };
  }>,
  segments: Array<SegmentRow & { setId: number }>,
): EditSet[] {
  return sets.map((set) => ({
    id: set.id,
    rev: set.rev,
    position: set.position,
    setTypeId: set.setTypeId,
    setTypeName: set.setType.displayName || set.setType.name,
    band: set.band ? { id: set.band.id, label: set.band.name } : null,
    incompleteReasonId: set.incompleteReasonId,
    segments: orderSegments(segments.filter((s) => s.setId === set.id)),
  }));
}

/** The citations and notes of segments, by segment ID. Two queries, whatever the number of segments. */
async function readSegmentExtras(db: PrismaClient, ids: number[]): Promise<Map<number, EditAttached[]>> {
  const out = new Map<number, EditAttached[]>();
  if (ids.length === 0) return out;
  const [citations, notes, references, externalIds] = await Promise.all([
    db.citation.findMany({ ...JOIN, where: { entityId: { in: ids } }, orderBy: { id: "asc" }, select: { id: true, rev: true, entityId: true } }),
    db.noteAttachment.findMany({
      ...JOIN,
      where: { entityId: { in: ids } },
      orderBy: { id: "asc" },
      select: { id: true, entityId: true, note: { select: { id: true, rev: true, _count: { select: { attachments: true } } } } },
    }),
    // A reference points at a record through its entity, from it or to it.
    db.reference.findMany({ ...JOIN, where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] }, orderBy: { id: "asc" }, select: { id: true, rev: true, fromId: true, toId: true } }),
    db.externalId.findMany({ ...JOIN, where: { entityId: { in: ids } }, orderBy: { id: "asc" }, select: { id: true, rev: true, entityId: true } }),
  ]);
  const add = (id: number, item: EditAttached) => out.set(id, [...(out.get(id) ?? []), item]);
  const wanted = new Set(ids);
  for (const r of references) {
    // The reference hangs from each row at its ends. The save removes it once.
    for (const end of new Set([r.fromId, r.toId])) if (wanted.has(end)) add(end, { type: "Reference", id: r.id, rev: r.rev });
  }
  for (const x of externalIds) add(x.entityId, { type: "ExternalId", id: x.id, rev: x.rev });
  for (const c of citations) add(c.entityId, { type: "Citation", id: c.id, rev: c.rev });
  for (const n of notes) {
    add(n.entityId, { type: "NoteAttachment", id: n.id });
    // A note that only this segment uses goes too, so no orphan note stays.
    if (n.note._count.attachments === 1) add(n.entityId, { type: "Note", id: n.note.id, rev: n.note.rev });
  }
  return out;
}

/** Records that need no search below them: a note goes with its attachment. */
const NO_EXPANSION = new Set(["Note", "NoteAttachment"]);

/**
 * What hangs from the records that hang from a segment, all the way down: for example the
 * instruments of a lineup entry. It follows the model's own list of what points at a record, so
 * no case is missed. Each level costs one query per referring model, whatever the number of
 * segments. Each record comes after the record it hangs from. It adds to `extras`.
 */
async function readDescendants(db: PrismaClient, roots: Array<{ owner: number; item: EditAttached }>, extras: Map<number, EditAttached[]>): Promise<void> {
  const tx = db as unknown as Tx;
  const seen = new Set(roots.map((r) => `${r.item.type}:${r.item.id}`));
  let level = roots.filter((r) => !NO_EXPANSION.has(r.item.type));
  while (level.length > 0) {
    const next: typeof level = [];
    const byType = new Map<string, typeof level>();
    for (const r of level) byType.set(r.item.type, [...(byType.get(r.item.type) ?? []), r]);
    for (const [type, records] of byType) {
      // A record can hang from several rows (a reference between two rows), so it has a list of owners.
      const ownerOf = new Map<number, number[]>();
      for (const r of records) ownerOf.set(r.item.id, [...(ownerOf.get(r.item.id) ?? []), r.owner]);
      for (const [model, fields] of referrersOf(type)) {
        if (model === "Changeset" || model === "Segment") continue;
        const rows = await delegateOf(tx, model).findMany({
          where: { OR: fields.map((field) => ({ [field]: { in: [...ownerOf.keys()] } })) },
          orderBy: { id: "asc" },
        });
        for (const row of rows) {
          const key = `${model}:${row.id as number}`;
          const field = fields.find((f) => typeof row[f] === "number" && ownerOf.has(row[f] as number));
          if (seen.has(key) || !field) continue;
          seen.add(key);
          const item: EditAttached = { type: model, id: row.id as number, ...(isUpdatable(model) ? { rev: row.rev as number } : {}) };
          for (const owner of ownerOf.get(row[field] as number) as number[]) {
            extras.set(owner, [...(extras.get(owner) ?? []), item]);
            next.push({ owner, item });
          }
        }
      }
    }
    level = next.filter((r) => !NO_EXPANSION.has(r.item.type));
  }
  // A note that only a deleted attachment uses goes too, so no orphan note stays.
  const attachments = [...extras.entries()].flatMap(([owner, list]) => list.filter((a) => a.type === "NoteAttachment" && !roots.some((r) => r.item.id === a.id && r.item.type === a.type)).map((a) => ({ owner, id: a.id })));
  if (attachments.length === 0) return;
  const found = await db.noteAttachment.findMany({
    where: { id: { in: attachments.map((a) => a.id) } },
    select: { id: true, note: { select: { id: true, rev: true, _count: { select: { attachments: true } } } } },
  });
  for (const f of found) {
    if (f.note._count.attachments !== 1) continue;
    const owner = attachments.find((a) => a.id === f.id)!.owner;
    extras.set(owner, [...(extras.get(owner) ?? []), { type: "Note", id: f.note.id, rev: f.note.rev }]);
  }
}

/**
 * Everything the show editor shows, for one show: fields, bill, sets with their segments and
 * the show's notes (public and private). A fixed number of queries, whatever the number of
 * segments. Returns null when the show does not exist. The caller has already checked the sign-in.
 */
export async function getShowEditData(id: number, db: PrismaClient = getPrisma()): Promise<ShowEditData | null> {
  const show = await db.show.findUnique({
    ...JOIN,
    where: { id },
    select: {
      id: true,
      rev: true,
      dateYear: true,
      dateMonth: true,
      dateDay: true,
      dateAsWritten: true,
      placeNameId: true,
      billedAs: true, legacyData: true, status: true,
      slug: true, entity: { select: { isPublic: true } },
      place: { select: { id: true, names: { orderBy: { position: "asc" }, select: { id: true, name: true } } } },
      placeName: { select: { name: true } },
      band: { select: { id: true, name: true } },
      bill: {
        orderBy: { position: "asc" },
        select: { id: true, rev: true, position: true, role: true, certainty: true, actBandId: true, actPersonId: true, actBand: { select: { name: true } }, actPerson: { select: { name: true } } },
      },
    },
  });
  if (!show) return null;
  const [sets, setTypes, reasons, attachments] = await Promise.all([
    db.set.findMany({
      ...JOIN,
      where: { showId: id },
      orderBy: [{ position: "asc" }, { id: "asc" }],
      select: { id: true, rev: true, position: true, setTypeId: true, incompleteReasonId: true, band: { select: { id: true, name: true } }, setType: { select: { name: true, displayName: true } } },
    }),
    db.setType.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true, displayName: true } }),
    db.incompleteReason.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
    db.noteAttachment.findMany({
      ...JOIN,
      where: { entityId: id },
      orderBy: { id: "asc" },
      select: { id: true, note: { select: { id: true, rev: true, body: true, isPublic: true, _count: { select: { attachments: true } } } } },
    }),
  ]);
  const segments = await db.segment.findMany({
    ...JOIN,
    where: { setId: { in: sets.map((set) => set.id) } },
    select: {
      id: true,
      rev: true,
      setId: true,
      parentId: true,
      sortKey: true,
      delivery: true,
      extent: true,
      joinsNext: true,
      portionNote: true,
      summary: true,
      workId: true,
      work: { select: { title: true, defaultDelivery: true } },
      cutAtStart: true,
      cutAtEnd: true,
      hasGaps: true,
      portion: { orderBy: { position: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
      appearances: { orderBy: { id: "asc" }, select: { id: true, rev: true, passage: { select: { label: true } } } },
      renditions: { orderBy: { id: "asc" }, select: { id: true, rev: true, description: true, passage: { select: { label: true } } } },
      vocals: { orderBy: { id: "asc" }, select: { id: true, rev: true, role: true, passageId: true, person: { select: { name: true } } } },
      lineup: { orderBy: { id: "asc" }, select: { id: true, rev: true, absent: true, memberOverride: true, person: { select: { name: true } } } },
      variants: { orderBy: { id: "asc" }, select: { id: true, rev: true } },
    },
  });
  const extras = await readSegmentExtras(db, segments.map((row) => row.id));
  const roots = segments.flatMap((row) => attachedOf({ ...row, extra: extras.get(row.id) ?? [] }).map((item) => ({ owner: row.id, item })));
  await readDescendants(db, roots, extras);
  const withExtras = segments.map((row): SegmentRow & { setId: number } => ({ ...row, extra: extras.get(row.id) ?? [] }));
  const workKinds = await db.workKind.findMany({ orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true, name: true } });
  const placeLabel = (names: string[]) => names[0] ?? "Unnamed place";
  return {
    id: show.id,
    rev: show.rev,
    title: `Show ${shortDate(show)}${show.placeName ? `, ${show.placeName.name}` : ""}`,
    year: show.dateYear,
    month: show.dateMonth,
    day: show.dateDay,
    dateAsWritten: show.dateAsWritten,
    place: show.place
      ? { id: show.place.id, label: placeLabel(show.place.names.map((n) => n.name)), names: show.place.names.map((n) => ({ id: n.id, label: n.name })) }
      : null,
    placeNameId: show.placeNameId,
    billedAs: show.billedAs,
    band: show.band ? { id: show.band.id, label: show.band.name } : null,
    status: show.status,
    bill: show.bill.map((entry) => ({
      id: entry.id,
      rev: entry.rev,
      position: entry.position,
      role: entry.role,
      certainty: entry.certainty,
      actName: entry.actBand?.name ?? entry.actPerson?.name ?? "Unnamed act",
      actHref: entry.actBandId !== null ? adminHref("Band", entry.actBandId) : entry.actPersonId !== null ? adminHref("Person", entry.actPersonId) : null,
    })),
    sets: buildSets(sets, withExtras),
    notes: attachments.map((row) => ({
      noteId: row.note.id,
      noteRev: row.note.rev,
      attachmentId: row.id,
      body: row.note.body,
      isPublic: row.note.isPublic,
      alsoAttachedTo: row.note._count.attachments - 1,
    })),
    setTypes: setTypes.map((type) => ({ id: type.id, label: type.displayName || type.name })),
    incompleteReasons: reasons.map((reason) => ({ id: reason.id, label: reason.name })),
    defaultWorkKindId: (workKinds.find((kind) => kind.name.toLowerCase() === "song") ?? workKinds[0])?.id ?? null,
    publicHref: show.entity.isPublic ? publicHref("Show", show.slug) : null,
    legacy: legacyParts(show.legacyData),
  };
}
