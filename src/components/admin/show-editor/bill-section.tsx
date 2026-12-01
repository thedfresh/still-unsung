"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { RecordLink } from "@/components/admin/ui/components";
import type { DraftBillEntry } from "@/lib/shows/draft";
import { addBill, canMove, moveBill, patchBill, removeBill } from "@/lib/shows/draft-ops";
import { BUTTON, FIELD, INPUT, markClass, MarkWord, PRIMARY, SECTION_CARD, useEditor } from "./editor-context";

const ROLES = [
  ["HEADLINER", "Headliner"],
  ["OPENER", "Opener"],
  ["CO_BILL", "Co-bill"],
] as const;
const CERTAINTY = [
  ["CONFIRMED", "Confirmed"],
  ["PROBABLE", "Probable"],
  ["POSSIBLE", "Possible"],
  ["UNKNOWN", "Not known"],
] as const;

function Choices({ options, value, onChange, label }: { options: ReadonlyArray<readonly [string, string]>; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <label className={FIELD}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className={INPUT}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function BillRow({ entry }: { entry: DraftBillEntry }) {
  const { doc, update, marks, pending } = useEditor();
  const mark = marks.get(entry.key);
  const name = entry.actName;
  return (
    <li className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-2`}>
      <p className="font-semibold">
        <RecordLink href={entry.actHref}>{name}</RecordLink>
      </p>
      <MarkWord kind={mark} />
      {entry.removed ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeBill(d, entry.key, false))}>
            Keep {name} on the bill
          </button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3">
            <Choices label={`Role of ${name}`} options={ROLES} value={entry.role} onChange={(role) => update((d) => patchBill(d, entry.key, { role }))} />
            <Choices label={`Certainty of ${name}`} options={CERTAINTY} value={entry.certainty} onChange={(certainty) => update((d) => patchBill(d, entry.key, { certainty }))} />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending || !canMove(doc.bill, entry.key, -1, (e) => e.removed)} className={BUTTON} onClick={() => update((d) => moveBill(d, entry.key, -1))}>
              Move up {name}
            </button>
            <button type="button" disabled={pending || !canMove(doc.bill, entry.key, 1, (e) => e.removed)} className={BUTTON} onClick={() => update((d) => moveBill(d, entry.key, 1))}>
              Move down {name}
            </button>
            <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeBill(d, entry.key))}>
              Remove {name}
            </button>
          </div>
        </>
      )}
    </li>
  );
}

interface NewAct {
  act: { kind: "band" | "person"; id: number } | null;
  role: string;
  certainty: string;
}
const BLANK_ACT: NewAct = { act: null, role: "HEADLINER", certainty: "CONFIRMED" };

/** The bill of the show: one ordered list of acts, with role and certainty (item 82). */
export function BillSection() {
  const { doc, update, pending, fail } = useEditor();
  const [draft, setDraft] = useState<NewAct>(BLANK_ACT);
  const [actKind, setActKind] = useState<"band" | "person">("band");
  const [actLabel, setActLabel] = useState("");
  return (
    <section aria-labelledby="bill" className="flex flex-col gap-3">
      <h2 id="bill" className="text-xl font-semibold">
        The bill
      </h2>
      {doc.bill.length === 0 ? (
        <p>No acts on the bill.</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {doc.bill.map((entry) => (
            <BillRow key={entry.key} entry={entry} />
          ))}
        </ol>
      )}
      <form
        aria-labelledby="add-act"
        className={`${SECTION_CARD} flex flex-col gap-3`}
        onSubmit={(event) => {
          event.preventDefault();
          if (!draft.act) return fail("Pick the act: a band or a person.");
          const act = draft.act;
          update((d) => addBill(d, act, actLabel, draft.role, draft.certainty));
          setDraft(BLANK_ACT);
          setActLabel("");
        }}
      >
        <h3 id="add-act" className="font-semibold">
          Add an act
        </h3>
        <Choices
          label="The act is"
          options={[
            ["band", "A band"],
            ["person", "A person"],
          ]}
          value={actKind}
          onChange={(v) => {
            setActKind(v as "band" | "person");
            setDraft({ ...draft, act: null });
            setActLabel("");
          }}
        />
        <RecordPicker
          key={actKind}
          kind={actKind}
          label="Act"
          value={draft.act ? { id: draft.act.id, label: actLabel } : null}
          emptyText="Nobody picked yet"
          onChange={(choice) => {
            setActLabel(choice?.label ?? "");
            setDraft({ ...draft, act: choice ? { kind: actKind, id: choice.id } : null });
          }}
        />
        <Choices label="Role" options={ROLES} value={draft.role} onChange={(role) => setDraft({ ...draft, role })} />
        <Choices label="Certainty" options={CERTAINTY} value={draft.certainty} onChange={(certainty) => setDraft({ ...draft, certainty })} />
        <button type="submit" disabled={pending} className={`${PRIMARY} self-start`}>
          Add to the bill
        </button>
      </form>
    </section>
  );
}
