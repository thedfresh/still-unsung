import type { ProposedRecord, WrittenFields } from "@/lib/data/changes/pending";
import { draftOfData, newKey, type DraftDoc, type ProposalConflict } from "./draft";
import { buildChanges } from "./draft-changes";
import { same } from "@/lib/same-value";
import type { ShowEditData } from "./edit-types";

/**
 * HSA-395: "Copy into my draft". An agent's proposal becomes the curator's own draft edits. The
 * server reads the show as stored now (`before`) and as the proposal would leave it (`after`), in
 * one trial run that rolls back. Here the difference between the two goes into the draft, record
 * by record and value by value, as if the curator had made it: a changed value is set, a new record
 * is a new record of the draft, a deleted record is marked removed. `buildChanges` stays the one
 * differ: it turns the draft into the edits of the save, as for any other edit.
 *
 * An unsaved draft is never lost. Where the draft changed the same value of the same record, or
 * changed a record the proposal deletes, the draft keeps its own value and the record is a
 * conflict to settle (`settleConflict`: keep mine, or take the agent's). Pure: no database, no React.
 */

type Obj = Record<string, unknown>;
type KeyedObj = Obj & { key: string };

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const isRecord = (v: unknown): v is KeyedObj => isObj(v) && typeof v.key === "string";
/** A list of records of the draft: each item has its own key (`seg-12`, `lu-new3`, `note-40`). */
const isRecordList = (...lists: unknown[]) => lists.some((l) => Array.isArray(l) && l.some(isRecord));
const recordsIn = (v: unknown): KeyedObj[] => (Array.isArray(v) ? v.filter(isRecord) : []);

/**
 * The values of a record that describe the stored record the draft began from, or the draft's own
 * bookkeeping: never taken from the proposal. The version stays the one the draft read, so the
 * save's version check still refuses a stale save. Order is the list's order (`positionsOf`, the
 * sort keys of a set's rows), never a stored position.
 */
const STORED = new Set([
  "key", "id", "rev", "noteId", "noteRev", "attachmentId", "entityId", "stored", "storedAbsent", "attached", "savedNumber", "citedAt", "evidenceOf",
  "elsewhere", "sortKey", "position", "moved", "typed", "follows", "clearedEntryKey",
]);

/** The draft's key prefix of each record type the show draft holds as a record with a key. */
const PREFIX: Record<string, string> = {
  BillEntry: "bill", Set: "set", Segment: "seg", LineupEntry: "lu", VocalEntry: "vo", PortionEntry: "pe", SegmentVariant: "tick", Rendition: "rd",
  Recording: "rec", ShowTapeWant: "tape", NoteAttachment: "note", Reference: "ref", Citation: "cite", ExternalId: "external",
};

interface Placed {
  record: KeyedObj;
  /** The list that holds it: the owner's key and the path to the list. */
  where: string;
}

/** Every record of a draft by its key, with the list that holds it. */
function recordsOf(doc: DraftDoc): Map<string, Placed> {
  const out = new Map<string, Placed>();
  const walk = (node: unknown, owner: string, path: string[]) => {
    if (Array.isArray(node)) {
      const where = `${owner}/${path.join(".")}`;
      for (const record of recordsIn(node)) {
        out.set(record.key, { record, where });
        for (const [p, v] of Object.entries(record)) walk(v, record.key, [p]);
      }
    } else if (isObj(node)) for (const [p, v] of Object.entries(node)) walk(v, owner, [...path, p]);
  };
  for (const list of ["bill", "lineup", "sets", "recordings", "tapeWants"] as const) walk(doc[list], "show", [list]);
  for (const [key, panel] of Object.entries(doc.panels)) walk(panel, `panel ${key}`, []);
  return out;
}

/** Whether the draft holds the stored record of this type and ID. */
function holds(doc: DraftDoc, records: Map<string, Placed>, type: string, id: number): boolean {
  if (type === "Show") return doc.showId === id;
  const all = () => [...records.values()].map((p) => p.record);
  if (type === "Note") return all().some((r) => r.noteId === id);
  if (type === "LineupInstrument") return all().some((r) => Array.isArray(r.instruments) && (r.instruments as Array<{ id: number | null }>).some((pick) => pick.id === id));
  return type in PREFIX && records.has(`${PREFIX[type]}-${id}`);
}

const OP_WORDS = { create: "adds", update: "changes", delete: "deletes" } as const;

interface Context {
  current: Map<string, Placed>;
  theirs: Map<string, Placed>;
  /** The note IDs stored now: a new attachment of one of them attaches that note. */
  storedNotes: Set<number>;
  /** The act of each bill row, by its ID in `after`: a new bill row of the draft names its act. */
  acts: Map<number, { kind: "band" | "person"; id: number }>;
  seq: number;
  /** The proposal's key of each new record, to the draft's new key. */
  newKeys: Map<string, string>;
  conflicts: ProposalConflict[];
}

function addConflict(ctx: Context, key: string, theirs: ProposalConflict["theirs"]) {
  if (theirs.length === 0) return;
  const found = ctx.conflicts.find((c) => c.key === key);
  if (found) found.theirs.push(...theirs);
  else ctx.conflicts.push({ key, theirs });
}

/** A value the proposal sets. An instrument pick it adds is a new pick of the draft. */
function taken(path: string[], value: unknown, current: unknown): unknown {
  if (path[path.length - 1] !== "instruments" || !Array.isArray(value)) return value;
  const had = new Set((Array.isArray(current) ? (current as Array<{ id: number | null }>) : []).map((p) => p.id));
  return (value as Array<{ instrumentId: number; id: number | null }>).map((pick) => (had.has(pick.id) ? pick : { ...pick, id: null }));
}

/**
 * One value of a record, or a part of it: `w` the draft's, `b` its base, `c` stored now, `t` the
 * proposal's. Where the proposal changed nothing, the draft's value stays. Where only the proposal
 * changed it, or both made the same change, the proposal's value is taken. Where both changed it
 * differently, the draft's stays and the proposal's goes into `found`.
 */
function mergeValue(w: unknown, b: unknown, c: unknown, t: unknown, path: string[], ctx: Context, found: ProposalConflict["theirs"]): unknown {
  if (isRecordList(w, b, c, t)) return mergeList(w, b, c, t, ctx);
  if (isObj(w) && isObj(c) && isObj(t) && (b === undefined || isObj(b))) {
    const out: Obj = { ...w };
    for (const p of new Set([...Object.keys(c), ...Object.keys(t)])) {
      if (path.length === 0 && STORED.has(p)) continue;
      const v = mergeValue(w[p], (b as Obj | undefined)?.[p], c[p], t[p], [...path, p], ctx, found);
      if (v === undefined) delete out[p];
      else out[p] = v;
    }
    return out;
  }
  if (same(t, c)) return w;
  const theirs = taken(path, t, c);
  if (same(w, b) || same(w, t)) return theirs;
  found.push({ path, value: theirs });
  return w;
}

function mergeRecord(w: KeyedObj, b: KeyedObj, c: KeyedObj, t: KeyedObj, ctx: Context): KeyedObj {
  const found: ProposalConflict["theirs"] = [];
  const out = mergeValue(w, b, c, t, [], ctx, found) as KeyedObj;
  addConflict(ctx, w.key, found);
  // A row the proposal moves within its set gives up its sort key first.
  return "sortKey" in t && t.sortKey !== c.sortKey ? { ...out, moved: true } : out;
}

/** A record the proposal deletes. One the draft changed stays as it is, a conflict to settle. */
function removedByTheirs(w: KeyedObj, b: KeyedObj, ctx: Context): KeyedObj {
  if (w.removed === true) return w;
  if (!same(w, b)) {
    addConflict(ctx, w.key, [{ path: ["removed"], value: true }]);
    return w;
  }
  return { ...w, removed: true };
}

/**
 * A record the proposal changes. A record the draft removed stays removed when the proposal only
 * leaves it as it is; where the proposal changes it, the change is a conflict to settle: the
 * agent's side restores the record with the agent's values.
 */
function updatedByTheirs(w: KeyedObj, b: KeyedObj, c: KeyedObj, t: KeyedObj, ctx: Context): KeyedObj {
  const merged = mergeRecord(w, b, c, t, ctx);
  if (w.removed !== true || same(merged, w)) return merged;
  const changed = Object.keys(merged).filter((p) => p !== "removed" && !same(merged[p], w[p]));
  addConflict(ctx, w.key, [{ path: ["removed"], value: false }, ...changed.map((p) => ({ path: [p], value: merged[p] }))]);
  return w;
}

/** A record the proposal adds, and every record under it: new records of the draft, with new keys. */
function fresh(node: unknown, ctx: Context): unknown {
  if (Array.isArray(node)) return node.map((x) => fresh(x, ctx));
  if (!isObj(node)) return node;
  const out: Obj = Object.fromEntries(Object.entries(node).map(([p, v]) => [p, fresh(v, ctx)]));
  if (!isRecord(node) || ctx.current.has(node.key)) return out;
  const kind = node.key.split("-")[0];
  const made = newKey({ seq: ctx.seq } as DraftDoc, kind);
  ctx.seq = made.seq;
  ctx.newKeys.set(node.key, made.key);
  out.key = made.key;
  if ("id" in node) out.id = null;
  if ("rev" in node) out.rev = 0;
  if ("removed" in node) out.removed = false;
  if ("noteId" in node) out.noteId = ctx.storedNotes.has(node.noteId as number) ? node.noteId : null;
  if ("noteRev" in node) out.noteRev = 0;
  if ("attachmentId" in node) out.attachmentId = null;
  if ("stored" in node) out.stored = [];
  if ("citedAt" in node) out.citedAt = [];
  if ("evidenceOf" in node) out.evidenceOf = 0;
  if ("elsewhere" in node) out.elsewhere = [];
  if (Array.isArray(node.instruments)) out.instruments = (node.instruments as Obj[]).map((pick) => ({ ...pick, id: null }));
  for (const p of ["storedAbsent", "attached", "savedNumber"]) delete out[p];
  if (kind === "bill") out.act = ctx.acts.get(node.id as number) ?? null;
  return out;
}

/**
 * One list of records. The draft's records stay in the draft's order, each merged with the
 * proposal's. One the proposal deletes is removed. When the draft kept the stored order and the
 * proposal changed it, the proposal's order is taken. A record the proposal adds goes after the
 * record before it in the proposal's list.
 */
function mergeList(wv: unknown, bv: unknown, cv: unknown, tv: unknown, ctx: Context): unknown {
  const w = recordsIn(wv);
  const c = new Map(recordsIn(cv).map((r) => [r.key, r]));
  const t = recordsIn(tv);
  const tBy = new Map(t.map((r) => [r.key, r]));
  const b = new Map(recordsIn(bv).map((r) => [r.key, r]));
  let out: KeyedObj[] = w.map((r) => {
    const stored = c.get(r.key);
    if (!stored) return r;
    const theirs = tBy.get(r.key);
    if (theirs) return updatedByTheirs(r, b.get(r.key) ?? stored, stored, theirs, ctx);
    return ctx.theirs.has(r.key) ? r : removedByTheirs(r, b.get(r.key) ?? stored, ctx);
  });
  const both = (list: KeyedObj[]) => list.filter((r) => c.has(r.key) && tBy.has(r.key) && w.some((x) => x.key === r.key)).map((r) => r.key);
  const [mine, now, theirs] = [both(out), both([...c.values()]), both(t)];
  if (same(mine, now) && !same(theirs, now)) {
    const queue = theirs.map((key) => out.find((r) => r.key === key)!);
    out = out.map((r) => (theirs.includes(r.key) ? queue.shift()! : r));
  } else if (!same(mine, now) && !same(theirs, now) && !same(mine, theirs)) {
    // Both put the rows in another order: the draft keeps its own, and the agent's is a conflict to settle.
    addConflict(ctx, theirs.find((key, i) => now[i] !== key)!, [{ path: ["order"], value: theirs }]);
    // The proposal's moves wait for the choice: the rows keep the draft's own mark.
    out = out.map((r) => {
      const rest: KeyedObj = { ...r };
      delete rest.moved;
      const mark = w.find((x) => x.key === r.key)?.moved;
      return mark === undefined ? rest : { ...rest, moved: mark };
    });
  }
  t.forEach((r, i) => {
    if (ctx.current.has(r.key)) return;
    const made = fresh(r, ctx) as KeyedObj;
    const before = t
      .slice(0, i)
      .reverse()
      .map((p) => ctx.newKeys.get(p.key) ?? p.key)
      .find((key) => out.some((o) => o.key === key));
    out.splice(before === undefined ? 0 : out.findIndex((o) => o.key === before) + 1, 0, made);
  });
  return wv === undefined && out.length === 0 ? wv : out;
}

/** The panels of the records that stay: each list of notes, mentions, citations and outside IDs merged. */
function mergePanels(w: DraftDoc, b: DraftDoc, c: DraftDoc, t: DraftDoc, ctx: Context): DraftDoc["panels"] {
  return Object.fromEntries(
    Object.entries(w.panels).map(([key, panel]) => {
      const [stored, theirs, base] = [c.panels[key], t.panels[key], b.panels[key] ?? c.panels[key]];
      if (!stored || !theirs) return [key, panel];
      const merged: Obj = { ...panel };
      for (const list of ["notes", "mentions", "citations", "externalIds"] as const) {
        const v = mergeList(panel[list], base?.[list], stored[list], theirs[list], ctx);
        if (v !== undefined) merged[list] = v;
      }
      return [key, merged as unknown as DraftDoc["panels"][string]];
    }),
  );
}

/** Give each reference to a record the proposal adds (a rendition's "which time") the record's new key. */
function renameNewKeys(node: unknown, newKeys: Map<string, string>): unknown {
  if (Array.isArray(node)) return node.map((x) => renameNewKeys(x, newKeys));
  if (!isObj(node)) return node;
  return Object.fromEntries(
    Object.entries(node).map(([p, v]) => [p, p === "entryKey" && typeof v === "string" && newKeys.has(v) ? newKeys.get(v) : renameNewKeys(v, newKeys)]),
  );
}

/** Why the draft cannot take the proposal; empty when it can. */
function refusals(current: DraftDoc, theirs: DraftDoc, now: Map<string, Placed>, then: Map<string, Placed>, records: ProposedRecord[]): string[] {
  const out: string[] = [];
  for (const r of records) {
    const held = r.op === "create" ? holds(theirs, then, r.type, r.id) : holds(current, now, r.type, r.id);
    if (!held) out.push(`It ${OP_WORDS[r.op]} ${r.label}, which the show draft does not hold.`);
  }
  for (const [key, placed] of then) {
    const stored = now.get(key);
    if (stored && stored.where !== placed.where) out.push("It moves a record to another set or row. Copy does not follow a move.");
  }
  // A new record has no panel until it is saved (draft-panels.ts).
  for (const [key, panel] of Object.entries(theirs.panels)) {
    if (current.panels[key]) continue;
    if (panel.notes.length + panel.mentions.length + panel.citations.length + (panel.externalIds?.length ?? 0) > 0) {
      out.push("It adds a note, mention, citation or outside ID to a record it also adds. The draft takes those only on a saved record.");
    }
  }
  return [...new Set(out)];
}

/** The draft's own key of a stored record, or null when its type has no key in the draft. */
const draftKeyOf = (type: string, id: number | null): string | null => (type === "Show" ? "show" : id !== null && type in PREFIX ? `${PREFIX[type]}-${id}` : null);

/**
 * The fields the proposal writes that the merged draft would not save: the draft's own edits are
 * built (`buildChanges`, the one differ) and each written field is looked for in them. An update
 * of a record in conflict is skipped: the draft keeps its value there until it is settled. An
 * order conflict is keyed to one row but holds for every row of its list: no sort key is looked for.
 */
function lostFields(base: DraftDoc, merged: DraftDoc, setTypes: ShowEditData["setTypes"], written: WrittenFields[], conflicts: ProposalConflict[]): string[] {
  const edits = buildChanges(base, merged, setTypes).flatMap((change) => change.edits as unknown as Array<{ op: string; type: string; id?: number; fields?: Record<string, unknown> }>);
  const [used, out] = [new Set<unknown>(), [] as string[]];
  for (const w of written) {
    const key = draftKeyOf(w.type, w.id);
    if (w.op === "update" && conflicts.some((c) => c.key === key)) continue;
    const ordered = conflicts.some((c) => c.theirs.some((t) => t.path[0] === "order" && (t.value as string[]).includes(key!)));
    const fields = w.op === "update" && ordered ? w.fields.filter((f) => f !== "sortKey" && f !== "position") : w.fields;
    if (fields.length === 0) continue;
    const mine = edits.filter((e) => e.op === w.op && e.type === w.type && (w.op === "create" || e.id === w.id) && !used.has(e));
    const found = w.op === "create" ? (mine.find((e) => fields.every((f) => f in (e.fields ?? {}))) ?? mine[0]) : mine[0]; if (found) used.add(found);
    for (const f of fields) if (!found || !(f in (found.fields ?? {}))) out.push(`It writes the ${w.type} field "${f}", which the show draft does not edit.`);
  }
  return [...new Set(out)];
}

export type CopyResult = { ok: true; work: DraftDoc; conflicts: number } | { ok: false; reasons: string[] };

/**
 * The draft with the proposal copied in. `base` and `work` are the draft; `before` and `after` the
 * show as stored now and as the proposal would leave it; `records` what the proposal writes.
 * Refused, with the reasons, when the proposal writes a record the draft does not hold (a new
 * work, person, band, place, passage or variant; another show), moves a record to another list,
 * puts notes on a record it adds, or writes a field the draft does not edit (`written`). The
 * draft's earlier conflicts stay.
 */
export function copyProposal(base: DraftDoc, work: DraftDoc, before: ShowEditData, after: ShowEditData, records: ProposedRecord[], written: WrittenFields[] = []): CopyResult {
  const current = draftOfData(before);
  const theirs = draftOfData(after);
  const now = recordsOf(current);
  const then = recordsOf(theirs);
  const reasons = refusals(current, theirs, now, then, records);
  if (reasons.length > 0) return { ok: false, reasons };
  const ctx: Context = {
    current: now,
    theirs: then,
    storedNotes: new Set([...now.values()].map((p) => p.record.noteId).filter((id): id is number => typeof id === "number")),
    acts: new Map(after.bill.map((e) => [e.id, e.actBandId !== null ? { kind: "band" as const, id: e.actBandId } : { kind: "person" as const, id: e.actPersonId! }])),
    seq: work.seq,
    newKeys: new Map(),
    conflicts: (work.conflicts ?? []).map((c) => ({ ...c, theirs: [...c.theirs] })),
  };
  const found: ProposalConflict["theirs"] = [];
  const show = mergeValue(work.show, base.show, current.show, theirs.show, [], ctx, found) as DraftDoc["show"];
  addConflict(ctx, "show", found);
  const list = <K extends "bill" | "lineup" | "sets" | "recordings" | "tapeWants">(k: K) => mergeList(work[k], base[k], current[k], theirs[k], ctx) as DraftDoc[K];
  const merged: DraftDoc = { ...work, show, bill: list("bill"), lineup: list("lineup"), sets: list("sets"), recordings: list("recordings"), tapeWants: list("tapeWants"), panels: mergePanels(work, base, current, theirs, ctx) };
  const next = renameNewKeys({ ...merged, lyrics: undefined }, ctx.newKeys) as DraftDoc;
  const out: DraftDoc = { ...next, lyrics: work.lyrics, seq: ctx.seq, conflicts: ctx.conflicts.length > 0 ? ctx.conflicts : undefined };
  if (out.lyrics === undefined) delete out.lyrics;
  if (out.conflicts === undefined) delete out.conflicts;
  const lost = lostFields(base, out, before.setTypes, written, ctx.conflicts);
  if (lost.length > 0) return { ok: false, reasons: lost };
  return { ok: true, work: out, conflicts: ctx.conflicts.length - (work.conflicts?.length ?? 0) };
}

/** The value at a path, set: each object on the way is copied. */
function setAt(node: unknown, path: string[], value: unknown): unknown {
  if (path.length === 0) return value;
  const obj = isObj(node) ? node : {};
  return { ...obj, [path[0]]: setAt(obj[path[0]], path.slice(1), value) };
}

/** The draft with `walk` run over each list of records of the draft that can hold a record. */
function walked(doc: DraftDoc, walk: (node: unknown) => unknown): DraftDoc {
  return { ...doc, bill: walk(doc.bill), lineup: walk(doc.lineup), sets: walk(doc.sets), recordings: walk(doc.recordings), tapeWants: walk(doc.tapeWants), panels: walk(doc.panels) } as DraftDoc;
}

/** The draft with the record of this key changed by `change`, wherever it is. */
function withRecord(doc: DraftDoc, key: string, change: (record: Obj) => Obj): DraftDoc {
  if (key === "show") return { ...doc, show: change(doc.show as unknown as Obj) as unknown as DraftDoc["show"] };
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!isObj(node)) return node;
    if (isRecord(node) && node.key === key) return change(node);
    return Object.fromEntries(Object.entries(node).map(([p, v]) => [p, walk(v)]));
  };
  return walked(doc, walk);
}

/**
 * Settle one conflict: keep the draft's values ("mine"), or take the agent's ("theirs") for every
 * value of the record where the two differ, so a song and its title come together.
 */
export function settleConflict(doc: DraftDoc, key: string, side: "mine" | "theirs"): DraftDoc {
  const conflict = doc.conflicts?.find((c) => c.key === key);
  if (!conflict) return doc;
  const rest = doc.conflicts!.filter((c) => c !== conflict);
  const next: DraftDoc = { ...doc, conflicts: rest };
  if (rest.length === 0) delete next.conflicts;
  if (side === "mine") return next;
  const order = conflict.theirs.find((t) => t.path[0] === "order");
  const reordered = order ? reorder(next, order.value as string[]) : next;
  const values = conflict.theirs.filter((t) => t.path[0] !== "order");
  if (values.length === 0) return reordered;
  return withRecord(reordered, key, (record) => values.reduce<Obj>((r, { path, value }) => setAt(r, path, value) as Obj, record));
}

/** The rows of these keys in this order, in the list that holds them; each row that changed place is marked moved. */
function reorder(doc: DraftDoc, keys: string[]): DraftDoc {
  const walk = (node: unknown): unknown => {
    if (!Array.isArray(node)) return isObj(node) ? Object.fromEntries(Object.entries(node).map(([p, v]) => [p, walk(v)])) : node;
    const items = node.map(walk);
    const have = new Set(recordsIn(items).map((r) => r.key));
    if (!keys.every((k) => have.has(k))) return items;
    const queue = keys.map((k) => items.find((r) => isRecord(r) && r.key === k) as KeyedObj);
    return items.map((r) => {
      if (!isRecord(r) || !keys.includes(r.key)) return r;
      const placed = queue.shift()!;
      return placed.key !== r.key && "sortKey" in placed ? { ...placed, moved: true } : placed;
    });
  };
  return walked(doc, walk);
}
