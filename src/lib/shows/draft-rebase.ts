import { draftOfData, type Change, type DraftDoc } from "./draft";
import { allLineup, type DraftLineupEntry } from "./draft-lineup";
import { isNewRecord, NEW_RECORD_ID } from "@/lib/records/new-records";
import { settleNewRecords } from "./draft-show";
import { allVocals, type DraftVocal } from "./draft-vocals";
import { createdInPanels, rebasePanels } from "./draft-panels";
import type { ShowEditData } from "./edit-types";

const allSegments = (doc: DraftDoc) => doc.sets.flatMap((s) => s.segments);
const kindOf = (key: string) => key.split("-")[0];

/** The stored records the draft does not know yet, oldest first: what a save created. */
function createdSince<T extends { id: number | null }>(stored: T[], before: T[]): T[] {
  return stored.filter((x) => !before.some((y) => y.id === x.id)).sort((a, b) => a.id! - b.id!);
}

/**
 * Bring the draft up to date after the ticked changes saved. `fresh` is the show as the page
 * read it after the save. A new record that saved takes the stored record's key, ID and
 * version. The saved edits create records in the order of the draft, so the n-th new record of
 * a kind is the n-th new stored record of that kind. A stored record that did not save keeps its
 * old base, so a later save still sees a version conflict. Returns null when the stored records
 * do not match what saved: the caller then drops the draft and keeps the stored data.
 */
export function rebaseAfterSave(
  oldBase: DraftDoc,
  work: DraftDoc,
  changes: Change[],
  ticked: ReadonlySet<string>,
  fresh: ShowEditData,
): { base: DraftDoc; work: DraftDoc } | null {
  const stored = draftOfData(fresh);
  if (changes.every((c) => ticked.has(c.key))) return { base: stored, work: stored };

  const savedNew = (kind: string) => changes.filter((c) => c.kind === "new" && ticked.has(c.key) && kindOf(c.key) === kind).map((c) => c.key);
  const map = new Map<string, string>();
  const pair = (keys: string[], found: Array<{ key: string }>) => {
    if (keys.length !== found.length) return false;
    keys.forEach((key, i) => map.set(key, found[i].key));
    return true;
  };
  const created = createdInPanels(stored, oldBase);
  const matches =
    pair(savedNew("bill"), createdSince(stored.bill, oldBase.bill)) &&
    pair(savedNew("set"), createdSince(stored.sets, oldBase.sets)) &&
    pair(savedNew("seg"), createdSince(allSegments(stored), allSegments(oldBase))) &&
    pair(savedNew("lu"), createdSince(allLineup(stored), allLineup(oldBase))) &&
    pair(savedNew("vo"), createdSince(allVocals(stored), allVocals(oldBase))) &&
    pair(savedNew("note"), created.notes) &&
    pair(savedNew("ref"), created.mentions) &&
    pair(savedNew("cite"), created.citations) &&
    pair(savedNew("rec"), createdSince(stored.recordings ?? [], oldBase.recordings ?? [])) &&
    pair(savedNew("external"), created.externalIds);
  if (!matches) return null;

  const remap = (key: string | null) => (key === null ? null : (map.get(key) ?? key));
  const gone = new Set(changes.filter((c) => c.kind === "removed" && ticked.has(c.key)).map((c) => c.key));
  const storedBill = new Map(stored.bill.map((e) => [e.key, e]));
  const storedSets = new Map(stored.sets.map((s) => [s.key, s]));
  const storedSegments = new Map(allSegments(stored).map((s) => [s.key, s]));
  const storedLineup = new Map(allLineup(stored).map((e) => [e.key, e]));
  const storedVocals = new Map(allVocals(stored).map((v) => [v.key, v]));
  const storedRecordings = new Map((stored.recordings ?? []).map((r) => [r.key, r]));
  const showTicked = ticked.has("show");
  // The show's new band saved with the show: a bill act that names it, still unsaved, now points at the stored band.
  const savedBand = showTicked && isNewRecord(work.show.fields.bandId) ? stored.show.fields.bandId : null;
  const settleAct = (act: DraftDoc["bill"][number]["act"]) => (savedBand !== null && act?.kind === "band" && act.id === NEW_RECORD_ID ? { ...act, id: savedBand } : act);
  // An entry that saved takes the stored key, ID and version, and what else `take` names.
  const rebaseEntries = <T extends { key: string }>(entries: T[], storedBy: Map<string, T>, take: (s: T) => Partial<T>) =>
    entries
      .filter((e) => !gone.has(e.key))
      .map((e) => {
        const s = ticked.has(e.key) ? storedBy.get(remap(e.key)!) : undefined;
        return s ? { ...e, ...take(s) } : e;
      });
  const rebaseLineup = (entries: DraftLineupEntry[]) => rebaseEntries(entries, storedLineup, (s) => ({ key: s.key, id: s.id, rev: s.rev, instruments: s.instruments, stored: s.stored }));
  const rebaseVocals = (entries: DraftVocal[]) => rebaseEntries(entries, storedVocals, (s) => ({ key: s.key, id: s.id, rev: s.rev }));

  const panels = rebasePanels(oldBase, work, stored, {
    saved: (key) => ticked.has(key),
    gone: (key) => gone.has(key),
    unsaved: (key) => changes.some((c) => c.key === key && !ticked.has(c.key)),
    remap: (key) => remap(key)!,
  });
  // A record that saved takes the stored key, ID, version and position. The rest stays as typed.
  const nextWork: DraftDoc = {
    ...work,
    showRev: showTicked ? stored.showRev : work.showRev,
    // A new place or band saved with the show: the draft now points at the stored one.
    show: showTicked ? settleNewRecords(work.show, stored.show) : work.show,
    bill: work.bill
      .filter((e) => !gone.has(e.key))
      .map((e) => {
        const s = ticked.has(e.key) ? storedBill.get(remap(e.key)!) : undefined;
        if (s) return { ...e, key: s.key, id: s.id, rev: s.rev, position: s.position, act: null };
        const act = settleAct(e.act);
        return act === e.act ? e : { ...e, act };
      }),
    sets: work.sets.filter((set) => !gone.has(set.key)).map((set) => {
      // A deleted new row has nothing to save: its strip goes with the save (HSA-356).
      const segments = set.segments.filter((g) => !gone.has(g.key) && !(g.removed && g.id === null)).map((g) => {
        const s = ticked.has(g.key) ? storedSegments.get(remap(g.key)!) : undefined;
        // A new work saved with its segment: the segment now points at the stored work.
        const made = s && g.newWork ? { newWork: false, workLabel: s.workLabel, values: { ...g.values, workId: s.values.workId } } : {};
        const parts = { lineup: rebaseLineup(g.lineup ?? []), vocals: rebaseVocals(g.vocals ?? []) };
        return s ? { ...g, ...made, ...parts, key: s.key, id: s.id, rev: s.rev } : { ...g, ...parts };
      });
      const s = ticked.has(set.key) ? storedSets.get(remap(set.key)!) : undefined;
      const lineup = rebaseLineup(set.lineup);
      return s ? { ...set, key: s.key, id: s.id, rev: s.rev, position: s.position, segments, lineup } : { ...set, segments, lineup };
    }),
    lineup: rebaseLineup(work.lineup),
    // A recording that saved takes the stored key, ID and version (HSA-360). Every recording that
    // is still stored takes what names it now: a saved change may have removed a citation.
    recordings: (work.recordings ?? [])
      .filter((r) => !gone.has(r.key))
      .map((r) => {
        const saved = ticked.has(r.key) ? storedRecordings.get(remap(r.key)!) : undefined;
        const now = saved ?? storedRecordings.get(r.key);
        const names = now ? { citedAt: now.citedAt, evidenceOf: now.evidenceOf } : {};
        return saved ? { ...r, key: saved.key, id: saved.id, rev: saved.rev, ...names } : { ...r, ...names };
      }),
    panels: panels.work,
  };

  // The base: the stored data for what saved, the old base for what did not.
  const oldBill = new Map(oldBase.bill.map((e) => [e.key, e]));
  const oldSets = new Map(oldBase.sets.map((s) => [s.key, s]));
  const oldSegments = new Map(allSegments(oldBase).map((s) => [s.key, s]));
  const oldLineup = new Map(allLineup(oldBase).map((e) => [e.key, e]));
  const oldVocals = new Map(allVocals(oldBase).map((e) => [e.key, e]));
  const oldRecordings = new Map((oldBase.recordings ?? []).map((r) => [r.key, r]));
  const unsaved = (key: string) => changes.some((c) => c.key === key && !ticked.has(c.key));
  const baseLineup = (entries: DraftLineupEntry[]) => entries.map((e) => (unsaved(e.key) ? (oldLineup.get(e.key) ?? e) : e));
  const baseVocals = (entries: DraftVocal[]) => entries.map((e) => (unsaved(e.key) ? (oldVocals.get(e.key) ?? e) : e));
  const nextBase: DraftDoc = {
    ...stored,
    showRev: showTicked ? stored.showRev : oldBase.showRev,
    show: showTicked ? stored.show : oldBase.show,
    bill: stored.bill.map((e) => (unsaved(e.key) ? oldBill.get(e.key)! : e)),
    sets: stored.sets.map((set) => ({
      ...(unsaved(set.key) ? oldSets.get(set.key)! : set),
      segments: set.segments.map((s) => ({ ...(unsaved(s.key) ? oldSegments.get(s.key)! : s), lineup: baseLineup(s.lineup ?? []), vocals: baseVocals(s.vocals ?? []) })),
      lineup: baseLineup(set.lineup),
    })),
    lineup: baseLineup(stored.lineup),
    recordings: (stored.recordings ?? []).map((r) => {
      const old = unsaved(r.key) ? oldRecordings.get(r.key) : undefined;
      return old ? { ...old, citedAt: r.citedAt, evidenceOf: r.evidenceOf } : r;
    }),
    panels: panels.base,
  };
  return { base: nextBase, work: nextWork };
}
