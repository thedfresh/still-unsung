import type { PrismaClient } from "@/generated/prisma/client";
import { byPosition, choices } from "@/lib/data/records/panel";
import { PANEL_ENTITY_SELECT, panelFieldsOf } from "@/lib/data/visibility/filters";
import { recordingRef } from "@/lib/data/wording/review";
import type { EditChoice, EditRecording } from "@/lib/shows/edit-types";
import { describeTarget } from "./review-map";
import { JOIN, TARGET_SELECT } from "./review-queries";

/**
 * The recordings of the show editor (HSA-360): every field of each recording of the show, where
 * each citation that names it is, and how many saved changes name it as their evidence. A
 * delete waits while either stays: the database keeps both (`onDelete: Restrict`). Also the lists
 * to pick from: the recording types and the systems of an outside ID. Five queries, whatever the
 * number of recordings.
 */
export async function readRecordings(
  db: PrismaClient,
  showId: number,
): Promise<{ rows: EditRecording[]; choices: EditChoice[]; recordingTypes: EditChoice[]; linkSystems: EditChoice[] }> {
  const [recordings, types, systems] = await Promise.all([
    db.recording.findMany({
      where: { showId },
      orderBy: { id: "asc" },
      select: {
        id: true,
        rev: true,
        recordingTypeId: true,
        recordingType: { select: { name: true } },
        taper: { select: { id: true, name: true } },
        lengthMinutes: true,
        inCirculation: true,
        featured: true,
        featuredText: true,
        source: true,
        recommended: true,
        showPlayer: true,
        entity: { select: PANEL_ENTITY_SELECT },
      },
    }),
    db.recordingType.findMany(byPosition),
    db.linkSystem.findMany(byPosition),
  ]);
  const ids = recordings.map((r) => r.id);
  const [citations, evidence] = await Promise.all([
    db.citation.findMany({ ...JOIN, where: { recordingId: { in: ids } }, orderBy: { id: "asc" }, select: { recordingId: true, entity: { select: TARGET_SELECT } } }),
    db.changeset.groupBy({ by: ["recordingId"], where: { recordingId: { in: ids } }, _count: { _all: true } }),
  ]);
  const rows = recordings.map(
    (r): EditRecording => ({
      id: r.id,
      rev: r.rev,
      recordingTypeId: r.recordingTypeId,
      taper: r.taper ? { id: r.taper.id, label: r.taper.name } : null,
      lengthMinutes: r.lengthMinutes,
      inCirculation: r.inCirculation,
      featured: r.featured,
      featuredText: r.featuredText,
      source: r.source,
      recommended: r.recommended,
      showPlayer: r.showPlayer,
      ...panelFieldsOf(r.entity),
      citedAt: citations.filter((c) => c.recordingId === r.id).map((c) => describeTarget(c.entity, showId).name),
      evidenceOf: evidence.find((e) => e.recordingId === r.id)?._count._all ?? 0,
    }),
  );
  return {
    rows,
    // What a citation can name as its recording (HSA-355): "SBD recording #12".
    choices: recordings.map((r) => ({ id: r.id, label: recordingRef(r.recordingType?.name ?? null, r.id) })),
    recordingTypes: choices(types),
    linkSystems: choices(systems),
  };
}
