"use client";

import { useRef, useState } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { RecordPicker } from "@/components/admin/record-picker";
import { RecordLink } from "@/components/admin/ui/components";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import type { DraftBillEntry } from "@/lib/shows/draft";
import { newPersonNamed } from "@/lib/people/new-person";
import { isNewRecord, newBandNamed } from "@/lib/records/new-records";
import { newPeopleInDraft } from "@/lib/shows/draft-lineup";
import { newBandsInDraft } from "@/lib/shows/draft-show";
import { addBill, moveBill, patchBill, removeBill } from "@/lib/shows/draft-ops";
import { Choices } from "@/components/admin/ui/choice-select";
import { HowSure } from "@/components/admin/ui/fact-line";
import { RecordGroup } from "@/components/admin/show-editor/record-group";
import { namesPart, summaryWords } from "@/lib/data/wording/record-groups";
import { Cite } from "./cite";
import { BUTTON, markClass, MarkWord, PRIMARY, proposedClass, ProposedWord, SECTION_CARD, useEditor } from "./editor-context";
import { useShowEntryPanel } from "./entry-menu";

const ROLES = [
  ["HEADLINER", "Headliner"],
  ["OPENER", "Opener"],
  ["CO_BILL", "Co-bill"],
] as const;
/** The act's name: a link to its record, or "(new band)" for one the save makes. */
function ActName({ entry }: { entry: DraftBillEntry }) {
  const name = entry.actName;
  return <span className="font-semibold">{entry.act && isNewRecord(entry.act.id) ? `${name} (new ${entry.act.kind})` : <RecordLink href={entry.actHref}>{name}</RecordLink>}</span>;
}

/**
 * One act of the bill on the one row pattern (HSA-512): the act, its role, how sure, and its cite
 * mark. The handle, Alt ↑ and Alt ↓ and the ⋯ move it; the ⋯ also cites it, opens its notes,
 * mentions and changes (HSA-352) and deletes it.
 */
function BillRow({ entry, index, count }: { entry: DraftBillEntry; index: number; count: number }) {
  const { update, marks, proposed, pending } = useEditor();
  const cite = useRef<CiteMarkHandle>(null);
  const mark = marks.get(entry.key);
  const offer = proposed.marks.get(entry.key);
  const name = entry.actName;
  const rowName = `${name} on the bill`;
  const panel = useShowEntryPanel(entry, rowName);
  const stored = entry.id !== null;
  return (
    <ListRow
      rowKey={entry.key}
      name={rowName}
      index={index}
      count={count}
      disabled={pending}
      className={`${markClass(mark)} ${proposedClass(offer, mark)}`}
      onMove={(to) => update((d) => moveBill(d, index, to))}
      onCite={stored ? () => cite.current?.cite() : undefined}
      panel={panel}
      onDelete={() => update((d) => removeBill(d, entry.key))}
    >
      <span className="flex min-h-11 items-center gap-2">
        <ActName entry={entry} />
        <MarkWord kind={mark} />
        <ProposedWord kind={offer} />
      </span>
      <Choices label={`Role of ${name}`} options={ROLES} value={entry.role} onChange={(role) => update((d) => patchBill(d, entry.key, { role }))} />
      <span className="flex min-h-11 items-center">
        <HowSure fact={name} value={entry.certainty} onChange={(certainty) => update((d) => patchBill(d, entry.key, { certainty }))} />
        {/* A stored row cites its own record, where the Sources view reads it (HSA-346). */}
        {stored ? <Cite recordKey={entry.key} name={rowName} aspect="SHOW_BILLING" handle={cite} /> : null}
      </span>
    </ListRow>
  );
}

/** A stored act deleted in the draft: struck through, with Keep, until the save. */
function RemovedAct({ entry }: { entry: DraftBillEntry }) {
  const { update, marks, pending } = useEditor();
  const mark = marks.get(entry.key) ?? "removed";
  return (
    <li className={`flex flex-wrap items-center gap-2 ${markClass(mark)}`}>
      <span className="line-through">{entry.actName}</span>
      <MarkWord kind={mark} />
      <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => removeBill(d, entry.key, false))}>
        Keep {entry.actName} on the bill
      </button>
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
  const { doc, update, pending, fail, madeNew } = useEditor();
  const [draft, setDraft] = useState<NewAct>(BLANK_ACT);
  const [actKind, setActKind] = useState<"band" | "person">("band");
  const [actLabel, setActLabel] = useState("");
  const kept = doc.bill.filter((entry) => !entry.removed);
  const removed = doc.bill.filter((entry) => entry.removed);
  return (
    <RecordGroup id="bill" title="The bill" summary={summaryWords([namesPart("Acts", kept.map((entry) => entry.actName))])} changes={["bill", ...doc.bill.map((entry) => `panels.${entry.key}`)]}>
      <div className="flex flex-wrap items-center gap-2">
        <span>Sources of the bill</span>
        {/* The same fact as "Billed as": the show's billing (HSA-350). */}
        <Cite recordKey="show" name="the show" aspect="SHOW_BILLING" context="the bill" />
      </div>
      {doc.bill.length === 0 ? <p>No acts on the bill.</p> : null}
      <RowList label="The bill" onReorder={pending ? undefined : (from, to) => update((d) => moveBill(d, from, to))}>
        {kept.map((entry, index) => (
          <BillRow key={entry.key} entry={entry} index={index} count={kept.length} />
        ))}
      </RowList>
      {removed.length > 0 ? (
        <ul aria-label="Acts taken off the bill" className="flex flex-col gap-2">
          {removed.map((entry) => (
            <RemovedAct key={entry.key} entry={entry} />
          ))}
        </ul>
      ) : null}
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
          // A new person or a new band, made in the same save (HSA-354). One typed name is one record.
          onNew={(name) => {
            const made = actKind === "person" ? newPersonNamed(name, newPeopleInDraft(doc), madeNew.people) : newBandNamed(name, newBandsInDraft(doc));
            setActLabel(made.label);
            setDraft({ ...draft, act: { kind: actKind, id: made.id } });
          }}
        />
        <Choices label="Role" options={ROLES} value={draft.role} onChange={(role) => setDraft({ ...draft, role })} />
        <HowSure fact="the new act" value={draft.certainty} onChange={(certainty) => setDraft({ ...draft, certainty })} />
        <button type="submit" disabled={pending} className={`${PRIMARY} self-start`}>
          Add to the bill
        </button>
      </form>
    </RecordGroup>
  );
}
