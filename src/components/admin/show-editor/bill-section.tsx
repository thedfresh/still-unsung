"use client";

import { useState } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { RecordLink } from "@/components/admin/ui/components";
import type { DraftBillEntry } from "@/lib/shows/draft";
import { newPersonNamed } from "@/lib/people/new-person";
import { newPeopleInDraft } from "@/lib/shows/draft-lineup";
import { addBill, canMove, moveBill, patchBill, removeBill } from "@/lib/shows/draft-ops";
import { CERTAINTY, Choices } from "./choice-select";
import { Cite } from "./cite";
import { BUTTON, markClass, MarkWord, PRIMARY, SECTION_CARD, useEditor } from "./editor-context";
import { EntryMenu } from "./entry-menu";

const ROLES = [
  ["HEADLINER", "Headliner"],
  ["OPENER", "Opener"],
  ["CO_BILL", "Co-bill"],
] as const;
function BillRow({ entry }: { entry: DraftBillEntry }) {
  const { doc, update, marks, pending } = useEditor();
  const mark = marks.get(entry.key);
  const name = entry.actName;
  return (
    <li className={`${SECTION_CARD} ${markClass(mark)} flex flex-col gap-2`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold">
          <RecordLink href={entry.actHref}>{name}</RecordLink>
        </p>
        {/* A stored row cites its own record, where the Sources view reads it (HSA-346), and has the entry menu (HSA-352). */}
        {entry.id !== null && !entry.removed ? <Cite recordKey={entry.key} name={`${name} on the bill`} aspect="SHOW_BILLING" /> : null}
        <span className="ml-auto" />
        <EntryMenu entry={entry} name={`${name} on the bill`} />
      </div>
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
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="bill" className="text-xl font-semibold">
          The bill
        </h2>
        {/* The same fact as "Billed as": the show's billing (HSA-350). */}
        <Cite recordKey="show" name="the show" aspect="SHOW_BILLING" context="the bill" />
      </div>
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
          // A new act is a person only: a new band is made from the show's band field.
          onNew={
            actKind === "person"
              ? (name) => {
                  const person = newPersonNamed(name, newPeopleInDraft(doc));
                  setActLabel(person.label);
                  setDraft({ ...draft, act: { kind: "person", id: person.id } });
                }
              : undefined
          }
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
