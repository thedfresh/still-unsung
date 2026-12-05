"use client";

import { useEffect, useState } from "react";
import { workPassagesAction } from "@/app/admin/picker-action";
import { RecordPicker } from "@/components/admin/record-picker";
import { COMPACT_INPUT_CLASS, TABLE_CLASS, TABLE_WRAP_CLASS, TD_CLASS, TEXT_BUTTON_CLASS, TH_CLASS } from "@/components/admin/ui/styles";
import type { DraftSegment } from "@/lib/shows/draft";
import { vocalWords } from "@/lib/shows/draft-panels";
import { addVocal, hasLead, isWholeRow, removeVocal, setVocalDelivery, setVocalRole, setVocalScope, singerName, VOCAL_ROLES, type DraftVocal, type VocalScope } from "@/lib/shows/draft-vocals";
import type { EditChoice, EditPassage } from "@/lib/shows/edit-types";
import { CellChoice, InlineChoice } from "./choice-select";
import { Cite } from "./cite";
import { markClass, MarkWord, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";
import { DELIVERY } from "./segment-fields";

/** A singer's delivery: the row's (blank), or one of the row's delivery choices. */
const VOCAL_DELIVERY = [["", "As row"], ...DELIVERY.slice(1)] as const;

const WHOLE = "whole";
const NOTE = "note";
const passageValue = (passage: EditChoice) => `p-${passage.id}`;

/** The passages of the row's work, read when the work changes. None while the row has no work. */
function usePassages(workId: number | null): EditPassage[] {
  const [found, setFound] = useState<{ workId: number | null; passages: EditPassage[] }>({ workId: null, passages: [] });
  useEffect(() => {
    if (workId === null) return;
    let live = true;
    void workPassagesAction({ workId }).then((result) => {
      if (live && result.ok) setFound({ workId, passages: result.data });
    });
    return () => {
      live = false;
    };
  }, [workId]);
  return found.workId === workId ? found.passages : [];
}

/** The scope choices: the whole row, each passage of the work, the passage picked now, and a description. */
function scopeOptions(passages: EditChoice[], vocal: DraftVocal): Array<[string, string]> {
  const listed = [...passages];
  if (vocal.passage && !listed.some((p) => p.id === vocal.passage?.id)) listed.push(vocal.passage);
  return [[WHOLE, "Whole row"], ...listed.map((p): [string, string] => [passageValue(p), `Passage: ${p.label}`]), [NOTE, "A description"]];
}

const scopeValue = (vocal: DraftVocal) => (vocal.passage ? passageValue(vocal.passage) : vocal.scopeNote !== null ? NOTE : WHOLE);

/** The cite mark of who sang and the entry menu, for a stored entry that stays (HSA-352). */
function VocalMarks({ vocal, where }: { vocal: DraftVocal; where: string }) {
  if (vocal.id === null || vocal.removed) return null;
  const name = vocalWords(vocal, where);
  return (
    <>
      <Cite recordKey={vocal.key} name={name} aspect="SEGMENT_VOCALS" />
      <EntryMenu entry={vocal} name={name} />
    </>
  );
}

/** One singer's line: who, role, scope, delivery, then the cite mark, the ⋯ menu and Remove. */
function SingerRow({ segment, vocal, passages, name }: { segment: DraftSegment; vocal: DraftVocal; passages: EditChoice[]; name: string }) {
  const { doc, update, marks, pending, fail } = useEditor();
  const who = singerName(vocal);
  const mark = marks.get(vocal.key) ?? (vocal.removed ? "removed" : undefined);
  const leadRefused = () => fail("This song already has a lead singer of the whole row. Give this singer another role or a part of the song.");
  const role = (next: string) => {
    if (setVocalRole(doc, segment.key, vocal.key, next) === doc && next !== vocal.role) return leadRefused();
    update((d) => setVocalRole(d, segment.key, vocal.key, next));
  };
  const scope = (value: string) => {
    const passage = [...passages, ...(vocal.passage ? [vocal.passage] : [])].find((p) => passageValue(p) === value);
    const next: VocalScope = value === NOTE ? { note: vocal.scopeNote ?? "" } : passage ? { passage: { id: passage.id, label: passage.label } } : null;
    if (setVocalScope(doc, segment.key, vocal.key, next) === doc && value !== scopeValue(vocal)) return leadRefused();
    update((d) => setVocalScope(d, segment.key, vocal.key, next));
  };
  return (
    <tr className={markClass(mark)}>
      <td className={TD_CLASS}>
        <MarkWord kind={mark} />
        {vocal.personId === null ? (
          <span>
            <i className="font-semibold">Unknown singer</i> <span className="text-muted">(not Hunter, not known)</span>
          </span>
        ) : (
          <span className={vocal.removed ? "line-through" : "font-semibold"}>{who}</span>
        )}
      </td>
      {vocal.removed ? (
        <td className={TD_CLASS} colSpan={4}>
          <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeVocal(d, segment.key, vocal.key, false))}>
            Keep {who} as {vocal.role.toLowerCase()}
          </button>
        </td>
      ) : (
        <>
          <td className={TD_CLASS}>
            <CellChoice label={`Role of ${who}`} options={VOCAL_ROLES} value={vocal.role} onChange={role} />
          </td>
          <td className={TD_CLASS}>
            <div className="flex min-w-0 flex-wrap items-center gap-1">
              <CellChoice label={`Scope of ${who}`} className="max-w-[13.75rem]" options={scopeOptions(passages, vocal)} value={scopeValue(vocal)} onChange={scope} />
              {vocal.passage === null && vocal.scopeNote !== null ? (
                <input
                  type="text"
                  aria-label={`The part ${who} sang`}
                  placeholder="last chorus only"
                  maxLength={200}
                  className={`${COMPACT_INPUT_CLASS} min-w-0 flex-1`}
                  value={vocal.scopeNote}
                  onChange={(e) => {
                    const note = e.target.value;
                    update((d) => setVocalScope(d, segment.key, vocal.key, { note }));
                  }}
                />
              ) : null}
            </div>
          </td>
          <td className={TD_CLASS}>
            <CellChoice label={`Delivery of ${who}`} options={VOCAL_DELIVERY} value={vocal.delivery ?? ""} className={vocal.delivery === null ? "text-muted" : ""} onChange={(v) => update((d) => setVocalDelivery(d, segment.key, vocal.key, v || null))} />
          </td>
          <td className={TD_CLASS}>
            <div className="flex flex-wrap items-center gap-2">
              <VocalMarks vocal={vocal} where={name} />
              <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => update((d) => removeVocal(d, segment.key, vocal.key))}>
                Remove {who} from the vocals
              </button>
            </div>
          </td>
        </>
      )}
    </tr>
  );
}

/**
 * "Sung by" in the opened row's Who band (HSA-353): one line per singer, with role, scope (the
 * whole row, a passage of the work, or a short description) and delivery (as the row, or the
 * singer's own). "+ Unknown singer" adds a singer who is not Hunter and not known. There is no
 * "how sure" on a singer: the model has none, and doubt goes in the singer's note. No entry: the
 * work's default singer sings it.
 */
export function VocalsTable({ segment, name }: { segment: DraftSegment; name: string }) {
  const { doc, update, fail, pending } = useEditor();
  const passages = usePassages(segment.values.workId);
  const [picked, setRole] = useState<string | null>(null);
  const role = picked ?? (hasLead(doc, segment.key) ? "HARMONY" : "LEAD");
  const vocals = segment.vocals ?? [];
  /** Adds the singer in the chosen role, unless the song has that lead, or this person in this role, already. */
  const add = (person: { id: number; label: string } | null) => {
    if (role === "LEAD" && hasLead(doc, segment.key)) return fail("This song already has a lead singer of the whole row. Add this singer as harmony or backing.");
    const there = doc.sets.flatMap((s) => s.segments).find((s) => s.key === segment.key);
    if (person && (there?.vocals ?? []).some((vocal) => !vocal.removed && isWholeRow(vocal) && vocal.personId === person.id && vocal.role === role)) return fail(`${person.label} is already in the vocals of this song.`);
    update((d) => addVocal(d, segment.key, person, role));
  };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex min-h-8 flex-wrap items-center gap-2">
        <h4 className="text-small font-semibold">Sung by</h4>
        <Cite recordKey={segment.key} name={name} aspect="SEGMENT_VOCALS" />
      </div>
      {vocals.length === 0 ? (
        <p className="text-small text-muted">Nobody recorded: the work&apos;s default singer sings it.</p>
      ) : (
        // `relative`: the hidden heading of the last column stays inside the scroll box on a phone.
        <div className={`${TABLE_WRAP_CLASS} relative max-w-full`}>
          <table className={TABLE_CLASS} aria-label={`Sung by on ${name}`}>
            <thead>
              <tr>
                <th scope="col" className={TH_CLASS}>
                  Singer
                </th>
                <th scope="col" className={TH_CLASS}>
                  Role
                </th>
                <th scope="col" className={TH_CLASS}>
                  Scope
                </th>
                <th scope="col" className={TH_CLASS}>
                  Delivery
                </th>
                <th scope="col" className={TH_CLASS}>
                  <span className="sr-only">Entry</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {vocals.map((vocal) => (
                <SingerRow key={vocal.key} segment={segment} vocal={vocal} passages={passages} name={name} />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-small">
        <InlineChoice label="Add the next singer as" options={VOCAL_ROLES} value={role} onChange={setRole} />
        <RecordPicker kind="person" label="Singer to add" value={null} emptyText="Nobody picked yet" compact="inline" onChange={(choice) => (choice ? add({ id: choice.id, label: choice.label }) : undefined)} />
        <button type="button" disabled={pending} className={TEXT_BUTTON_CLASS} onClick={() => add(null)}>
          + Unknown singer
        </button>
      </div>
    </div>
  );
}
