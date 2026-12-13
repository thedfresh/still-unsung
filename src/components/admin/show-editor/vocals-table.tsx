"use client";

import { useRef, useState } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { ListButton } from "@/components/admin/record-editor/controls";
import { RecordPicker } from "@/components/admin/record-picker";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { COMPACT_INPUT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { DraftSegment } from "@/lib/shows/draft";
import { vocalWords } from "@/lib/shows/draft-panels";
import { addSinger, clashesAsSaved, removeVocal, setVocalDelivery, setVocalRole, setVocalScope, singerName, typeVocalNote, VOCAL_ROLES, type DraftVocal, type VocalScope } from "@/lib/shows/draft-vocals";
import type { EditChoice, EditPassage } from "@/lib/shows/edit-types";
import { CellChoice, InlineChoice } from "@/components/admin/ui/choice-select";
import { Cite } from "./cite";
import { markClass, MarkWord, proposedClass, ProposedWord, useEditor, useNewPerson } from "./editor-context";
import { useShowEntryPanel } from "./entry-menu";
import { DELIVERY } from "./segment-fields";

/** A singer's delivery: the row's (blank), or one of the row's delivery choices. */
const VOCAL_DELIVERY = [["", "As row"], ...DELIVERY.slice(1)] as const;

const WHOLE = "whole";
const NOTE = "note";
const passageValue = (passage: EditChoice) => `p-${passage.id}`;

/**
 * The scope choices: the whole row, each passage of the work, a description, and the stored
 * passage when it is not one of the work's (marked "another work": the save refuses it, rule 13).
 * While the passages are being read, a stored passage is not marked.
 */
function scopeOptions(passages: EditChoice[] | null, vocal: DraftVocal): Array<[string, string]> {
  const listed = passages ?? [];
  const options = listed.map((p): [string, string] => [passageValue(p), `Passage: ${p.label}`]);
  const stored = vocal.passage;
  if (stored && !listed.some((p) => p.id === stored.id)) options.push([passageValue(stored), `Passage: ${stored.label}${passages === null ? "" : " (another work)"}`]);
  return [[WHOLE, "Whole row"], ...options, [NOTE, "A description"]];
}

/**
 * The name of each line's controls: the singer and the role ("Jerry Garcia (lead)"). The part
 * is not in it, so a name does not change while the description is typed. Two lines that read
 * alike get a number, so every name is unique.
 */
function lineNames(vocals: DraftVocal[]): Map<string, string> {
  const base = (vocal: DraftVocal) => `${singerName(vocal)} (${vocal.role.toLowerCase()})`;
  const seen = new Map<string, number>();
  const names = new Map<string, string>();
  for (const vocal of vocals) {
    const text = base(vocal);
    seen.set(text, (seen.get(text) ?? 0) + 1);
    names.set(vocal.key, text);
  }
  const index = new Map<string, number>();
  for (const vocal of vocals) {
    const text = names.get(vocal.key) ?? "";
    if ((seen.get(text) ?? 0) < 2) continue;
    index.set(text, (index.get(text) ?? 0) + 1);
    names.set(vocal.key, `${text} no. ${index.get(text)}`);
  }
  return names;
}

const scopeValue = (vocal: DraftVocal) => (vocal.passage ? passageValue(vocal.passage) : vocal.scopeNote !== null ? NOTE : WHOLE);

/**
 * One singer's line on the one row pattern (HSA-512): who, role, scope, delivery and the cite mark
 * of who sang. The ⋯ cites the entry, opens its notes, mentions and changes (HSA-352) and deletes it.
 */
function SingerRow({ segment, vocal, passages, name, line, index, count }: { segment: DraftSegment; vocal: DraftVocal; passages: EditChoice[] | null; name: string; line: string; index: number; count: number }) {
  const { doc, update, marks, proposed, pending, fail } = useEditor();
  const cite = useRef<CiteMarkHandle>(null);
  const who = singerName(vocal);
  const on = `${line} on ${name}`;
  const stored = vocal.id !== null && !vocal.removed;
  const entryName = vocalWords(vocal, name, line);
  const panel = useShowEntryPanel(vocal, entryName);
  const mark = marks.get(vocal.key) ?? (vocal.removed ? "removed" : undefined);
  const leadRefused = () => fail("This singer is already in the vocals with this role and part of the song. Change the role or the part.");
  const role = (next: string) => {
    if (setVocalRole(doc, segment.key, vocal.key, next) === doc && next !== vocal.role) return leadRefused();
    update((d) => setVocalRole(d, segment.key, vocal.key, next));
  };
  const keep = () => {
    if (removeVocal(doc, segment.key, vocal.key, false) === doc) return leadRefused();
    update((d) => removeVocal(d, segment.key, vocal.key, false));
  };
  const describe = (note: string) => {
    update((d) => typeVocalNote(d, segment.key, vocal.key, note));
  };
  const scope = (value: string) => {
    const passage = [...(passages ?? []), ...(vocal.passage ? [vocal.passage] : [])].find((p) => passageValue(p) === value);
    const next: VocalScope = value === NOTE ? { note: vocal.scopeNote ?? "" } : passage ? { passage: { id: passage.id, label: passage.label } } : null;
    if (setVocalScope(doc, segment.key, vocal.key, next) === doc && value !== scopeValue(vocal)) return leadRefused();
    update((d) => setVocalScope(d, segment.key, vocal.key, next));
  };
  return (
    <ListRow
      rowKey={vocal.key}
      name={entryName}
      index={index}
      count={count}
      disabled={pending}
      className={`${markClass(mark)} ${proposedClass(proposed.marks.get(vocal.key), mark)}`}
      onCite={stored ? () => cite.current?.cite() : undefined}
      panel={panel}
      onDelete={vocal.removed ? undefined : () => update((d) => removeVocal(d, segment.key, vocal.key))}
    >
      <span className="flex min-h-8 items-center gap-1 text-small">
        <MarkWord kind={mark} />
        <ProposedWord kind={proposed.marks.get(vocal.key)} />
        {vocal.personId === null ? (
          <span>
            <i className="font-semibold">Unknown singer</i> <span className="text-muted">(not Hunter, not known)</span>
          </span>
        ) : (
          <span className={vocal.removed ? "line-through" : "font-semibold"}>{who}</span>
        )}
      </span>
      {vocal.removed ? (
        <button type="button" disabled={pending} className={`${TEXT_BUTTON_CLASS} text-small`} aria-label={`Keep ${on}`} onClick={keep}>
          Keep {who} as {vocal.role.toLowerCase()}
        </button>
      ) : (
        <>
          <CellChoice label={`Role of ${on}`} options={VOCAL_ROLES} value={vocal.role} onChange={role} />
          <span className="flex min-w-0 flex-wrap items-center gap-1">
              <CellChoice label={`Scope of ${on}`} className="max-w-[13.75rem]" options={scopeOptions(passages, vocal)} value={scopeValue(vocal)} onChange={scope} />
              {vocal.passage === null && vocal.scopeNote !== null ? (
                <input
                  type="text"
                  aria-label={`Description of the scope of ${on}`}
                  placeholder="last chorus only"
                  maxLength={200}
                  className={`${COMPACT_INPUT_CLASS} min-w-0 flex-1`}
                  value={vocal.scopeNote}
                  onChange={(e) => describe(e.target.value)}
                  onBlur={() => {
                    if (clashesAsSaved(doc, segment.key, vocal.key)) leadRefused();
                  }}
                />
              ) : null}
          </span>
          <CellChoice label={`Delivery of ${on}`} options={VOCAL_DELIVERY} value={vocal.delivery ?? ""} className={vocal.delivery === null ? "text-muted" : ""} onChange={(v) => update((d) => setVocalDelivery(d, segment.key, vocal.key, v || null))} />
          {stored ? <Cite recordKey={vocal.key} name={entryName} aspect="SEGMENT_VOCALS" handle={cite} /> : null}
        </>
      )}
    </ListRow>
  );
}

/**
 * "Sung by" in the opened row's Who band (HSA-353): one line per singer, with role, scope (the
 * whole row, a passage of the work, or a short description) and delivery (as the row, or the
 * singer's own). "+ Add an unknown singer" adds a singer who is not Hunter and not known. There is no
 * "how sure" on a singer: the model has none, and doubt goes in the singer's note. No entry: the
 * work's default singer sings it.
 */
export function VocalsTable({ segment, name, passages }: { segment: DraftSegment; name: string; passages: EditPassage[] | null }) {
  const { doc, update, fail, pending } = useEditor();
  const newPerson = useNewPerson();
  const [picked, setRole] = useState<string | null>(null);
  const role = picked ?? "LEAD";
  const vocals = segment.vocals ?? [];
  const names = lineNames(vocals);
  /** Adds the singer in the chosen role. A removed stored entry of the same singer, role and scope comes back instead. */
  const add = (person: { id: number; label: string } | null) => {
    const added = addSinger(doc, segment.key, person, role);
    if ("refusal" in added) return fail(added.refusal);
    update((d) => {
      const again = addSinger(d, segment.key, person, role);
      return "doc" in again ? again.doc : d;
    });
  };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-h-8 flex-wrap items-center gap-2">
        <h4 className="text-small font-semibold">Sung by</h4>
        <Cite recordKey={segment.key} name={name} aspect="SEGMENT_VOCALS" />
      </div>
      {vocals.length === 0 ? <p className="text-small text-muted">Nobody recorded: the work&apos;s default singer sings it.</p> : null}
      <RowList label={`Sung by on ${name}`}>
        {vocals.map((vocal, index) => (
          <SingerRow key={vocal.key} segment={segment} vocal={vocal} passages={passages} name={name} line={names.get(vocal.key) ?? singerName(vocal)} index={index} count={vocals.length} />
        ))}
      </RowList>
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small">
        <InlineChoice label="Add the next singer as" options={VOCAL_ROLES} value={role} onChange={setRole} />
        <RecordPicker kind="person" label="Singer to add" value={null} emptyText="Nobody picked yet" onChange={(choice) => (choice ? add({ id: choice.id, label: choice.label }) : undefined)} onNew={(typed) => add(newPerson(typed))} />
        <ListButton label="Add an unknown singer" disabled={pending} onClick={() => add(null)} />
      </div>
    </div>
  );
}
