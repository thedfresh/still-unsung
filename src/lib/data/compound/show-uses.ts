import { modelInfo } from "@/lib/content-access";
import type { Tx } from "@/lib/data/changes/rows";
import { showOfWords } from "@/lib/data/labels/show-title";
import { describeTarget } from "@/lib/data/shows/review-map";
import { MAIN_PLACE_NAME } from "@/lib/data/places/main-name";
import { MENTION_TARGET_SELECT } from "@/lib/data/shows/review-queries";
import { showInUseWords, type ShowUses } from "@/lib/data/wording/evidence";
import type { Part } from "./parts";

/**
 * Rule 36 (HSA-393): a show is not deleted with what hangs from it while a record outside it
 * still points at it or at one of its records. Three things count, each named by where it is:
 *
 * - a citation on another record that names one of its recordings;
 * - a mention on another record that names the show or one of its records (the walk of the parts
 *   would delete it, and the other record would lose it without a word);
 * - a saved change that names one of its recordings as its evidence.
 *
 * A wikilink in a text is not a stored link: the text keeps its words, the link reads as plain
 * words, and an undo brings the record back to it. `gone` is every record the delete takes, the
 * show too. A fixed number of queries.
 */
export async function showUses(tx: Tx, showId: number, gone: readonly Pick<Part, "type" | "id">[]): Promise<ShowUses> {
  const recordingIds = gone.filter((p) => p.type === "Recording").map((p) => p.id);
  const goneCitations = gone.filter((p) => p.type === "Citation").map((p) => p.id);
  const entityIds = gone.filter((p) => modelInfo(p.type).entityKind).map((p) => p.id);
  const [citations, mentions, evidenceOf] = await Promise.all([
    recordingIds.length === 0
      ? []
      : tx.citation.findMany({ where: { recordingId: { in: recordingIds }, id: { notIn: goneCitations } }, orderBy: { id: "asc" }, select: { entity: { select: MENTION_TARGET_SELECT } } }),
    tx.reference.findMany({ where: { toId: { in: entityIds }, fromId: { notIn: entityIds } }, orderBy: { id: "asc" }, select: { from: { select: MENTION_TARGET_SELECT } } }),
    recordingIds.length === 0 ? 0 : tx.changeset.count({ where: { recordingId: { in: recordingIds } } }),
  ]);
  return {
    citedAt: citations.map((c) => describeTarget(c.entity, showId).name),
    mentionedOn: mentions.map((r) => describeTarget(r.from, showId).name),
    evidenceOf,
  };
}

/** The show as its delete names it: "the show of 1980-11-14, Test Band, Test Radio". Null when it does not exist. */
export async function showDeleteName(tx: Tx, showId: number): Promise<string | null> {
  const show = await tx.show.findUnique({
    where: { id: showId },
    select: { dateYear: true, dateMonth: true, dateDay: true, dateAsWritten: true, placeNameId: true, placeName: { select: { name: true } }, place: { select: MAIN_PLACE_NAME }, band: { select: { name: true } } },
  });
  return show ? showOfWords(show) : null;
}

/** Rule 36's refusal of a show's delete, in words; null when nothing outside the show points at it. */
export async function showInUseRefusal(tx: Tx, showId: number, gone: readonly Pick<Part, "type" | "id">[]): Promise<string | null> {
  const uses = await showUses(tx, showId, gone);
  if (uses.citedAt.length === 0 && uses.mentionedOn.length === 0 && uses.evidenceOf === 0) return null;
  return showInUseWords((await showDeleteName(tx, showId)) ?? `show ${showId}`, uses);
}
