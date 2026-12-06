import { rowFactsOf, rowLine } from "../labels/row-line.ts";
import { renditionTimeWords } from "../wording/passages.ts";
import { setNumberOf } from "./set-numbers.ts";
import { duplicates, idsIn, listWords, whereIn, type Check, type Violation } from "./types.ts";

/** The set and segment rules of architecture 3.2: 9, 11, 12 and 13. */

/** Item 97: the type of a show's one main set. */
const MAIN_SET = "Set";

/** Item 97: a main set's type has a number ("Set", "Set 1", "First set"); an encore or a soundcheck has none. */
export function isMainSetType(typeName: string): boolean {
  return setNumberOf(typeName) !== null;
}

/** Rule 9: sets in a show have distinct positions, and a show's one main set has the type "Set". */
export const setPositions: Check = async (db, scope) => {
  const sets = await db.set.findMany({
    where: whereIn("showId", idsIn(scope, "Show")),
    select: { id: true, showId: true, position: true, setType: { select: { name: true } } },
  });
  const out: Violation[] = [];
  for (const group of duplicates(sets, (set) => `${set.showId}:${set.position}`).values()) {
    const showId = group[0].showId;
    out.push({ rule: 9, record: `Show ${showId}`, message: `Show ${showId} has ${group.length} sets at position ${group[0].position} (sets ${listWords(group.map((set) => set.id))}): give each a position of its own.` });
  }
  const mains = new Map<number, typeof sets>();
  for (const set of sets) if (isMainSetType(set.setType.name)) mains.set(set.showId, [...(mains.get(set.showId) ?? []), set]);
  for (const [showId, main] of mains) {
    if (main.length !== 1 || main[0].setType.name === MAIN_SET) continue;
    out.push({ rule: 9, record: `Set ${main[0].id}`, message: `Show ${showId} has one main set, so its type is "${MAIN_SET}", not "${main[0].setType.name}" (set ${main[0].id}), which implies a second set.` });
  }
  return out;
};

/** Rule 11: a set is a flat list, so its segments have distinct sort keys. No segment has a parent: the schema has no such column. */
export const segmentSortKeys: Check = async (db, scope) => {
  const segments = await db.segment.findMany({ where: whereIn("setId", idsIn(scope, "Set")), select: { id: true, setId: true, sortKey: true } });
  return [...duplicates(segments, (segment) => `${segment.setId}:${segment.sortKey}`).values()].map((group) => ({
    rule: 11,
    record: `Set ${group[0].setId}`,
    message: `Set ${group[0].setId} has ${group.length} segments in one place (segments ${listWords(group.map((segment) => segment.id))}): move one before or after the other.`,
  }));
};

/** Rule 12 (item 111): a talk segment (spoken, no work) has one speaker, in "delivered by". */
export const oneSpeaker: Check = async (db, scope) => {
  const talk = await db.segment.findMany({
    where: { ...whereIn("id", idsIn(scope, "Segment")), workId: null, delivery: "SPOKEN" },
    select: { id: true, deliveredById: true, vocals: { select: { personId: true } } },
  });
  return talk.flatMap((segment) => {
    const speakers = new Set([segment.deliveredById, ...segment.vocals.map((vocal) => vocal.personId)].filter((id) => id !== null));
    if (speakers.size < 2) return [];
    return [{ rule: 12, record: `Segment ${segment.id}`, message: `Segment ${segment.id} is talk with ${speakers.size} speakers (people ${listWords([...speakers])}): give each speaker a segment of their own.` }];
  });
};

const HANGERS = {
  id: true,
  workId: true,
  wordsFromWorkId: true,
  tuneFromWorkId: true,
  wordsVersion: { select: { id: true, workId: true } },
  tuneVersion: { select: { id: true, workId: true } },
  portion: { select: { id: true, passage: { select: { workId: true } } } },
  renditions: { select: { id: true, passageId: true, passage: { select: { workId: true, label: true } }, portionEntry: { select: { segmentId: true, passageId: true } } } },
  vocals: { select: { id: true, passage: { select: { workId: true } } } },
  appearances: { select: { id: true, passage: { select: { kind: true } } } },
} as const;

/**
 * Rule 13: what hangs from a segment belongs to its work (the work, or the work its words or tune
 * come from): its versions, the passages of its portion, its renditions and its vocal scopes. Its
 * variants are rule 28's: each is a variant of its words version, so of that version's work. A
 * rendition's place in the portion is in the same segment. An appearance points at a motif.
 */
export const segmentParts: Check = async (db, scope) => {
  const segments = await db.segment.findMany({ where: whereIn("id", idsIn(scope, "Segment")), select: HANGERS });
  const out: Violation[] = [];
  // A rendition whose "which time" is an entry of another passage; named by its row line after the loop (HSA-394).
  const otherTime: Array<{ renditionId: number; segmentId: number; passage: string }> = [];
  for (const s of segments) {
    const works = new Set([s.workId, s.wordsFromWorkId, s.tuneFromWorkId].filter((id) => id !== null));
    const wrong: string[] = [];
    const check = (what: string, workId: number | null | undefined) => {
      if (workId != null && !works.has(workId)) wrong.push(what);
    };
    check(`version ${s.wordsVersion?.id}`, s.wordsVersion?.workId);
    check(`version ${s.tuneVersion?.id}`, s.tuneVersion?.workId);
    for (const entry of s.portion) check(`portion entry ${entry.id}`, entry.passage.workId);
    for (const rendition of s.renditions) {
      check(`rendition ${rendition.id}`, rendition.passage?.workId);
      if (rendition.portionEntry && rendition.portionEntry.segmentId !== s.id) wrong.push(`rendition ${rendition.id} (its portion entry)`);
      else if (rendition.portionEntry && rendition.passageId !== null && rendition.portionEntry.passageId !== rendition.passageId) {
        otherTime.push({ renditionId: rendition.id, segmentId: s.id, passage: rendition.passage?.label ?? "" });
      }
    }
    for (const vocal of s.vocals) check(`vocal entry ${vocal.id}`, vocal.passage?.workId);
    if (wrong.length > 0) out.push({ rule: 13, record: `Segment ${s.id}`, message: `Segment ${s.id}: ${listWords(wrong)} belong to another work. Choose parts of the segment's own work.` });
    const notMotif = s.appearances.filter((appearance) => appearance.passage.kind !== "MOTIF");
    if (notMotif.length > 0) {
      out.push({ rule: 13, record: `Segment ${s.id}`, message: `Segment ${s.id}: appearance ${listWords(notMotif.map((a) => a.id))} points at a passage that is not a motif.` });
    }
  }
  if (otherTime.length > 0) {
    const lines = new Map((await rowFactsOf(db, otherTime.map((r) => r.segmentId))).map((facts) => [facts.segmentId, rowLine(facts, "place")]));
    for (const r of otherTime) out.push({ rule: 13, record: `Rendition ${r.renditionId}`, message: renditionTimeWords(lines.get(r.segmentId) ?? "", r.passage) });
  }
  return out;
};
