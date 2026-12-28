import type { UpdateKind } from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/db";
import { entity, row, songWorkKind } from "./show-builder";

/** An invented song and an invented Hunter band, as the ids of their records. */
export async function inventedTuneAndBand(): Promise<{ tune: number; bandId: number }> {
  const tune = await entity("WORK");
  await row("works", ["id", "title", "slug", "workKindId"], [tune, "Invented Tune", "invented-tune", await songWorkKind()]);
  const bandId = await entity("BAND");
  await row("bands", ["id", "name", "slug", "isHunterBand"], [bandId, "Invented Band", "invented-band", true]);
  return { tune, bandId };
}

/** Where a stored row of Recent updates points: its show (and the show first named), its line and the records the line names. */
export interface StoredAt {
  show?: number | null;
  first?: number | null;
  line?: string;
  named?: number[];
}

/** Write one stored row of Recent updates, with an applied changeset of its own, changed at `changedAt`. Invented data only. */
export async function storedUpdate(kind: UpdateKind, changedAt: Date, at: StoredAt = {}): Promise<void> {
  const db = getPrisma();
  const user = await db.user.findFirstOrThrow({ select: { id: true } });
  const changeset = await db.changeset.create({ data: { userId: user.id, path: "ADMIN", status: "APPLIED", ownKnowledge: true, summary: "Invented change", appliedAt: changedAt } });
  const show = at.show === undefined ? null : at.show;
  await db.recentUpdate.create({
    data: { changesetId: changeset.id, kind, changedAt, firstShowId: at.first === undefined ? show : at.first, showId: show, line: at.line ?? null, namedIds: at.named ?? [] },
  });
}
