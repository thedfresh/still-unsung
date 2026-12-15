"use client";

import { useContext, useRef } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { AddRow, dropRow, patchRow, Section, TextField, type Update } from "@/components/admin/record-editor/controls";
import { useRowChanges, useSavedDraft } from "@/components/admin/record-editor/record-editor";
import { RecordCiteMark } from "@/components/admin/record-editor/record-cite";
import { NoteCard } from "@/components/admin/record-editor/panel-text";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS } from "@/components/admin/ui/styles";
import { isMarkedMainName, mainPlaceName } from "@/lib/data/labels/main-place-name";
import { itemNamesByKey, noteNames } from "@/lib/data/labels/item-label";
import { nameSummaryWords } from "@/lib/data/wording";
import { MAIN_NAME_WORDS, mainNameRemoveWords, nameInUseWords,nameYearsText, placeNamesNote, SHOWN_NAME_MARK, type ShownNameReason } from "@/lib/data/wording/places";
import { moveKept } from "@/lib/order/move-item";
import type { PlaceDraft, PlaceEditData, PlaceNameRow, PlaceNameUse } from "@/lib/places/edit-types";
import { citationEdits, noteEdits } from "@/lib/records/panel-edits";
import type { CitationRow, NoteRow } from "@/lib/records/edit-types";

/** Move a name among the names that stay; a removed name keeps its place at the end of the list. */
const moveName = (d: PlaceDraft, from: number, to: number): PlaceDraft => ({ ...d, names: moveKept(d.names, from, to) });

/** The notes and the citations of one name: a name is its own record. */
interface NameParts {
  notes: NoteRow[];
  citations: CitationRow[];
}

/** A name's own notes and citations. A new name has no record yet, so it gets them after its save. */
function NameDetails({ row, who, update }: { row: PlaceNameRow; who: string; update: Update<PlaceDraft> }) {
  // A note is called by its saved first words, so its label does not change while it is typed.
  const savedNotes = new Map((useSavedDraft<PlaceDraft>()?.names.find((n) => n.key === row.key)?.notes ?? []).map((n) => [n.key, n.body]));
  if (row.id === null) return <p className="text-small text-muted">Save the new name first. Then add its note or cite a source.</p>;
  /** The draft of the one name, so the shared note and citation cards work on it as on a record. */
  const part: Update<NameParts> = (change) =>
    update((d) => ({
      ...d,
      names: d.names.map((n) => (n.key === row.key ? { ...n, ...change({ notes: n.notes, citations: n.citations }) } : n)),
    }));
  const notes = row.notes.filter((n) => !n.removed);
  const noteName = noteNames(notes, (note) => savedNotes.get(note.key) ?? "");
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-small font-semibold">
        Notes of {who} ({notes.length})
      </h3>
      <RowList label={`Notes of ${who}`}>
        {notes.map((note, i) => (
          <NoteCard key={note.key} row={note} name={`${noteName.get(note.key) ?? "the note"} of ${who}`} index={i} count={notes.length} update={part} />
        ))}
      </RowList>
      <AddRow list="notes" label={`Add a note to ${who}`} update={part} row={{ attachmentId: null, body: "", publicMark: false, alsoAttachedTo: 0 }} />
    </div>
  );
}

interface CardProps {
  row: PlaceNameRow;
  /** What the row is called: the stored name, or "the new name" for a name not saved yet (`itemNames`). */
  who: string;
  index: number;
  count: number;
  shown: boolean;
  /** True when the row is the main name (item 194): the marked name, else the latest. */
  main: boolean;
  /** True when the curator chose this name as the main name: it cannot be removed. */
  marked: boolean;
  use: PlaceNameUse | undefined;
  update: Update<PlaceDraft>;
}

/** The row's "Main name" choice (item 194): one radio group over the names, so one name at a time. A name not saved yet cannot be chosen. */
function MainNameChoice({ row, who, main, update }: Pick<CardProps, "row" | "who" | "main" | "update">) {
  const id = row.id;
  return (
    <label className={COMPACT_CHOICE_CLASS} title={id === null ? MAIN_NAME_WORDS.unsaved : undefined}>
      <input
        type="radio"
        name="place-main-name"
        className={COMPACT_CHOICE_INPUT_CLASS}
        aria-label={`${MAIN_NAME_WORDS.choice}: ${who}`}
        checked={main}
        disabled={id === null}
        onChange={() => update((d) => ({ ...d, mainNameId: id }))}
      />
      {MAIN_NAME_WORDS.choice}
    </label>
  );
}

function NameCard({ row, who, index, count, shown, main, marked, use, update }: CardProps) {
  const set = (patch: Partial<PlaceNameRow>) => update((d) => ({ ...d, names: patchRow(d.names, row.key, patch) }));
  /** Why the name stays: a show uses it, its delete would take an outside ID or a mention, or it is the chosen main name. */
  const blocked = (row.id !== null && use ? nameInUseWords(row.name, use) : null) ?? (marked ? mainNameRemoveWords(row.name) : null);
  const refusal = useContext(SaveRefusal);
  const found: string[] = [];
  noteEdits(row.id ?? 0, { notes: [] }, row, found);
  citationEdits(row.id ?? 0, { citations: [] }, row, found);
  const cite = useRef<CiteMarkHandle>(null);
  return (
    <ListRow
      rowKey={row.key}
      name={who}
      index={index}
      count={count}
      onMove={(to) => update((d) => moveName(d, index, to))}
      onDelete={() => update((d) => ({ ...d, names: dropRow(d.names, row.key) }))}
      // A new name has no record to cite until its save.
      onCite={row.id === null ? undefined : () => cite.current?.cite()}
      blocked={blocked}
      summary={nameSummaryWords({ notes: row.notes.filter((n) => !n.removed).length, citations: row.citations.filter((c) => !c.removed).length })}
      refused={found.length > 0 && refusal !== ""}
      details={<NameDetails row={row} who={who} update={update} />}
    >
      <div className="min-w-48 flex-1">
        <TextField label={`Spelling of ${who}`} value={row.name} onChange={(name) => set({ name })} hint={row.id === null ? "A new name is added at the end of the list." : undefined} />
      </div>
      <RecordCiteMark
        handle={cite}
        name={who}
        rows={row.id === null ? undefined : row.citations}
        change={(edit) => update((d) => ({ ...d, names: d.names.map((n) => (n.key === row.key ? { ...n, citations: edit(n.citations) } : n)) }))}
      />
      <MainNameChoice row={row} who={who} main={main} update={update} />
      <p className="min-w-0 max-w-full pb-2 text-small">
        {row.id === null ? null : nameYearsText(use ?? { shows: 0, unnamed: 0, firstYear: null, lastYear: null })} {shown ? <strong>{SHOWN_NAME_MARK}</strong> : null}
      </p>
    </ListRow>
  );
}

/**
 * The Names card (HSA-537): the place's names in the order they show, each with a drag handle and
 * ↑ ↓ (HSA-528). Its note says which name the site shows, from the one rule (`placeNamesNote`).
 */
export function NamesCard({ draft, update, data }: { draft: PlaceDraft; update: Update<PlaceDraft>; data: PlaceEditData }) {
  const shown = draft.names.filter((n) => !n.removed);
  const next = Math.max(0, ...draft.names.map((n) => n.position)) + 1;
  const used = new Map(data.namesUsed.map((n) => [n.nameId, n]));
  const saved = useSavedDraft<PlaceDraft>();
  const storedName = new Map((saved?.names ?? []).map((n) => [n.key, n.name]));
  // A name is called by its saved spelling, so its label does not change while it is typed.
  const who = itemNamesByKey(
    shown,
    (row) => {
      const stored = storedName.get(row.key);
      return stored !== undefined ? `the name "${stored}"` : "";
    },
    "name",
  );
  // The site shows the main public name (the place tree's rule): a private name never gets the mark (HSA-541).
  const hidden = new Set(data.privateNameIds);
  const shownPublic = shown.filter((row) => row.id === null || !hidden.has(row.id));
  const onSite = mainPlaceName(shownPublic, draft.mainNameId);
  const main = mainPlaceName(shown, draft.mainNameId);
  const why: ShownNameReason = isMarkedMainName(shownPublic, draft.mainNameId) ? "chosen" : isMarkedMainName(shown, draft.mainNameId) ? "chosen-private" : "latest";
  return (
    <Section id="names" title="Names, in the order they show" note={placeNamesNote(onSite?.name.trim() || null, why)}>
      <p className="text-small text-muted">Drag a name by its handle, or use ↑ ↓. A moved name turns green and counts as one change. When a name was in use comes from the shows.</p>
      <RowList label="Names" changes={useRowChanges(draft, (d) => d.names)} onReorder={(from, to) => update((d) => moveName(d, from, to))}>
        {shown.map((row, index) => (
          <NameCard key={row.key} row={row} who={who.get(row.key) ?? "the new name"} index={index} count={shown.length} shown={row === onSite} main={row === main} marked={row.id !== null && row.id === draft.mainNameId} use={used.get(row.id ?? -1)} update={update} />
        ))}
      </RowList>
      <AddRow list="names" label="Add a name" update={update} row={{ name: "", position: next, notes: [], citations: [] }} />
    </Section>
  );
}
