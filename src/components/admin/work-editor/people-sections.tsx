"use client";

import { useRef } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { useRowChanges } from "@/components/admin/record-editor/record-editor";
import { AddRow, choiceOptions, dropRow, patchRow, SelectField, Section } from "@/components/admin/record-editor/controls";
import { HowSure } from "@/components/admin/ui/fact-line";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { DraftCiteMark, useNewPerson } from "@/components/admin/record-editor/record-cite";
import { workPeopleOf } from "@/lib/works/work-edits";
import { moveKept } from "@/lib/order/move-item";
import { coverPatch, coverValue } from "@/lib/works/credit-cover";
import type { CreditRow, SingerRow, WorkDraft } from "@/lib/works/edit-types";
import type { Choice } from "@/lib/records/edit-types";
import { itemNamesByKey } from "@/lib/data/labels/item-label";
import type { EditorProps } from "./editor-props";
import { countNote } from "@/lib/data/wording/record-groups";

/** Move a credit among the credits that stay: the save stores the credits in this order. */
const moveCredit = (d: WorkDraft, from: number, to: number): WorkDraft => ({ ...d, credits: moveKept(d.credits, from, to) });

/** The things a credit may cover: the whole work, and a version or passage when it has them. */
function coverOptions(data: EditorProps["data"], row: CreditRow): Array<[string, string]> {
  const options: Array<[string, string]> = [["work", "The whole work"]];
  for (const v of data.creditVersions) options.push([`version:${v.id}`, `Version: ${v.label}`]);
  for (const p of data.creditPassages) options.push([`passage:${p.id}`, `Passage: ${p.label}`]);
  return options.some(([value]) => value === coverValue(row)) ? options : [...options, [coverValue(row), "Another record"]];
}

/** The name of each kept credit: the person and the role ("Robert Hunter (lyrics)"), or "the new credit" before a person is picked. */
const creditNames = (rows: CreditRow[], roles: Choice[]) =>
  itemNamesByKey(
    rows,
    (row) => {
      if (row.personLabel.trim() === "") return "";
      const role = roles.find((r) => r.id === row.roleId)?.label;
      return role ? `${row.personLabel.trim()} (${role.toLowerCase()})` : row.personLabel;
    },
    "credit",
  );

/**
 * The name of each kept default singer: the person. A saved singer with no person is the
 * unknown singer ("not Hunter, singer not known"); a new row with no person yet is "the new singer".
 */
const singerNames = (rows: SingerRow[]) => itemNamesByKey(rows, (row) => row.personLabel || (row.id === null ? "" : "the unknown singer"), "singer");

function CreditCard({ row, name, index, count, props }: { row: CreditRow; name: string; index: number; count: number; props: EditorProps }) {
  const { update, data } = props;
  const set = (patch: Partial<CreditRow>) => update((d) => ({ ...d, credits: patchRow(d.credits, row.key, patch) }));
  const newPerson = useNewPerson();
  const cite = useRef<CiteMarkHandle>(null);
  const options = coverOptions(data, row);
  // A person made here (item 152): the same typed name in two credits, or in "Written for", is one new person.
  const makeNew = (name: string) =>
    update((d) => {
      const person = newPerson(name, workPeopleOf(d));
      return { ...d, credits: patchRow(d.credits, row.key, { personId: person.id, personLabel: person.label }) };
    });
  return (
    <ListRow
      rowKey={row.key}
      name={name}
      index={index}
      count={count}
      onMove={(to) => update((d) => moveCredit(d, index, to))}
      onCite={() => cite.current?.cite()}
      onDelete={() => update((d) => ({ ...d, credits: dropRow(d.credits, row.key) }))}
    >
      <div className="min-w-48 flex-1">
        <PersonField label={`Person of ${name}`} emptyText="No person yet" clearable={false} personId={row.personId} personLabel={row.personLabel} onChange={set} onNew={makeNew} />
      </div>
      <SelectField label={`Role of ${name}`} value={String(row.roleId)} onChange={(v) => set({ roleId: Number(v) })} options={choiceOptions(data.creditRoles)} />
      {options.length > 1 ? <SelectField label={`What ${name} covers`} value={coverValue(row)} onChange={(v) => set(coverPatch(v))} options={options} /> : null}
      <SelectField
        label={`How ${name} is credited`}
        value={row.kind}
        onChange={(kind) => set({ kind })}
        options={[
          ["AS_CREDITED", "As credited"],
          ["ATTRIBUTED", "Attributed"],
        ]}
      />
      <div className="flex min-h-11 min-w-0 items-end">
        <HowSure fact={`the credit of ${name}`} value={row.certainty} onChange={(certainty) => set({ certainty })} />
        <DraftCiteMark handle={cite} name="the work" aspect="WORK_CREDIT" context={`the credit of ${name}`} draft={props.draft} update={update} />
      </div>
    </ListRow>
  );
}

/** Who wrote the work, in order: credits as credited or attributed, with a role and a certainty. */
export function CreditsSection(props: EditorProps) {
  const { draft, update, data } = props;
  const shown = draft.credits.filter((c) => !c.removed);
  const names = creditNames(shown, data.creditRoles);
  return (
    <Section id="credits" title="Credits" note={draft.fields.traditional ? "Traditional" : countNote(shown.length, "credit")}>
      {draft.fields.traditional ? <p>The work is marked traditional. A traditional work usually has no credit.</p> : null}
      {shown.length === 0 ? <p>No credits.</p> : null}
      <RowList label="Credits" changes={useRowChanges(draft, (d) => d.credits)} onReorder={(from, to) => update((d) => moveCredit(d, from, to))}>
        {shown.map((row, index, all) => (
          <CreditCard key={row.key} row={row} name={names.get(row.key) ?? "the new credit"} index={index} count={all.length} props={props} />
        ))}
      </RowList>
      <AddRow list="credits" label="Add a credit" update={update} row={{ personId: null, personLabel: "", roleId: data.creditRoles[0]?.id ?? 0, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED" }} />
    </Section>
  );
}

/** One default singer. The singers have no order, so the row has no Move. */
function SingerCard({ row, name, index, count, update }: { row: SingerRow; name: string; index: number; count: number; update: EditorProps["update"] }) {
  const set = (patch: Partial<SingerRow>) => update((d) => ({ ...d, singers: patchRow(d.singers, row.key, patch) }));
  return (
    <ListRow rowKey={row.key} name={name} index={index} count={count} added={row.id === null} onDelete={() => update((d) => ({ ...d, singers: dropRow(d.singers, row.key) }))}>
      <div className="min-w-48 flex-1">
        <PersonField label={`Who ${name} is`} emptyText="Unknown: not Hunter, singer not known" personId={row.personId} personLabel={row.personLabel} onChange={set} />
      </div>
    </ListRow>
  );
}

/** The default lead singers. A singer counts when in the lineup; with none, Hunter sings (item 33). */
export function SingersSection({ draft, update }: EditorProps) {
  const shown = draft.singers.filter((s) => !s.removed);
  const names = singerNames(shown);
  return (
    <Section id="singers" title="Default singers" kind="played" note={countNote(shown.length, "singer")}>
      <p>A song may have several default lead singers. Each one sings it when that person is in the lineup. With none in the lineup, Hunter sings.</p>
      {shown.length === 0 ? <p>No default singers.</p> : null}
      <RowList label="Default singers">
        {shown.map((row, index) => (
          <SingerCard key={row.key} row={row} name={names.get(row.key) ?? "the new singer"} index={index} count={shown.length} update={update} />
        ))}
      </RowList>
      <AddRow list="singers" label="Add a default singer" update={update} row={{ personId: null, personLabel: "" }} />
    </Section>
  );
}
