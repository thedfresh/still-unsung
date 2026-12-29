import type { PrismaClient } from "@/generated/prisma/client";
import { externalAddress } from "@/lib/external-address";
import { FLAC_24_LABEL, recordingLinkLabels } from "@/lib/recordings/archive-links";
import { allOf, publicName, visibleWhere } from "@/lib/data/visibility";
import { NAMED } from "./selects";
import { loadRecordingLinks, type RecordingLinkRow } from "./show-queries";
import type { PublicRecording, PublicRecordingLink } from "./show-types";

/**
 * The links a reader sees of one recording, labelled by `recordingLinkLabels`: the show page and
 * the tapes page (HSA-666) read this one rule. Only a secure web address becomes a link, and a
 * link only to identify or to read the recording is left out.
 */
export function publicRecordingLinks(rows: readonly RecordingLinkRow[]): PublicRecordingLink[] {
  const secure = rows.flatMap((link) => {
    if (link.linkSystem.purpose === "IDENTIFY" || link.linkSystem.purpose === "READ") return [];
    const url = externalAddress(link.linkSystem.urlTemplate, link.value);
    return url.startsWith("https://") ? [{ system: link.linkSystem.name, value: link.value, url }] : [];
  });
  const labels = recordingLinkLabels(secure);
  // The 24-bit copy's link is held back for now (user, 2026-12-09); it is stored and can come back.
  return secure.map((link, i) => ({ label: labels[i], url: link.url })).filter((link) => link.label !== FLAC_24_LABEL);
}

/**
 * The public recordings of the shows, by show, each with its type, taper and links, in the order
 * of the show page (HSA-666). A private recording, and a private taper's name, never come. Two
 * queries, whatever the number of shows.
 */
export async function publicRecordingsOfShows(db: PrismaClient, showIds: readonly number[]): Promise<Map<number, PublicRecording[]>> {
  const recordings = await db.recording.findMany({
    where: allOf(visibleWhere("recording"), { showId: { in: [...showIds] } }),
    orderBy: { id: "asc" },
    select: { id: true, showId: true, lengthMinutes: true, inCirculation: true, recordingType: { select: { name: true } }, taper: NAMED },
  });
  const links = await loadRecordingLinks(db, recordings.map((one) => one.id));
  const linksOf = new Map<number, RecordingLinkRow[]>();
  for (const link of links) linksOf.set(link.entityId, [...(linksOf.get(link.entityId) ?? []), link]);
  const byShow = new Map<number, PublicRecording[]>();
  for (const one of recordings) {
    const recording: PublicRecording = {
      id: one.id,
      type: one.recordingType?.name ?? null,
      taper: publicName(one.taper),
      lengthMinutes: one.lengthMinutes,
      inCirculation: one.inCirculation,
      links: publicRecordingLinks(linksOf.get(one.id) ?? []),
    };
    byShow.set(one.showId, [...(byShow.get(one.showId) ?? []), recording]);
  }
  return byShow;
}
