"use client";

import { PersonField } from "@/components/admin/record-editor/person-field";
import { AddRow, CARD, choiceOptions, patchRow, RemoveRow, SelectField, Section } from "@/components/admin/record-editor/controls";
import { HowSure } from "@/components/admin/ui/fact-line";
import { DraftCiteMark, useNewPerson } from "@/components/admin/record-editor/record-cite";
import { newPeopleOf } from "@/lib/people/new-person";
import { coverPatch, coverValue } from "@/lib/works/credit-cover";
import type { CreditRow, SingerRow } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";

/** The things a credit may cover: the whole work, and a version or passage when it has them. */
function coverOptions(data: EditorProps["data"], row: CreditRow): Array<[string, string]> {
  const options: Array<[string, string]> = [["work", "The whole work"]];
  for (const v of data.creditVersions) options.push([`version:${v.id}`, `Version: ${v.label}`]);
  for (const p of data.creditPassages) options.push([`passage:${p.id}`, `Passage: ${p.label}`]);
  return options.some(([value]) => value === coverValue(row)) ? options : [...options, [coverValue(row), "Another record"]];
}

function CreditCard({ row, index, props }: { row: CreditRow; index: number; props: EditorProps }) {
  const { update, data } = props;
  const set = (patch: Partial<CreditRow>) => update((d) => ({ ...d, credits: patchRow(d.credits, row.key, patch) }));
  const newPerson = useNewPerson();
  const options = coverOptions(data, row);
  // A person made here (item 152): the same typed name in two credits is one new person.
  const makeNew = (name: string) =>
    update((d) => {
      const person = newPerson(name, newPeopleOf(d.credits.filter((c) => !c.removed).map((c) => ({ id: c.personId, label: c.personLabel }))));
      return { ...d, credits: patchRow(d.credits, row.key, { personId: person.id, personLabel: person.label }) };
    });
  return (
    <li className={CARD}>
      <PersonField label={`Person of credit ${index + 1}`} emptyText="No person yet" clearable={false} personId={row.personId} personLabel={row.personLabel} onChange={set} onNew={makeNew} />
      <SelectField label={`Role of credit ${index + 1}`} value={String(row.roleId)} onChange={(v) => set({ roleId: Number(v) })} options={choiceOptions(data.creditRoles)} />
      {options.length > 1 ? <SelectField label={`Credit ${index + 1} covers`} value={coverValue(row)} onChange={(v) => set(coverPatch(v))} options={options} /> : null}
      <SelectField
        label={`Credit ${index + 1} is`}
        value={row.kind}
        onChange={(kind) => set({ kind })}
        options={[
          ["AS_CREDITED", "As credited"],
          ["ATTRIBUTED", "Attributed"],
        ]}
      />
      <div>
        <HowSure fact={`credit ${index + 1}`} value={row.certainty} onChange={(certainty) => set({ certainty })} />
        <DraftCiteMark name="the work" aspect="WORK_CREDIT" context={`credit ${index + 1}`} draft={props.draft} update={update} />
      </div>
      <RemoveRow list="credits" rowKey={row.key} label={`Remove credit ${index + 1}`} update={update} />
    </li>
  );
}

/** Who wrote the work: credits as credited or attributed, with a role and a certainty. */
export function CreditsSection(props: EditorProps) {
  const { draft, update, data } = props;
  const shown = draft.credits.filter((c) => !c.removed);
  return (
    <Section id="credits" title="Credits">
      {draft.fields.traditional ? <p>The work is marked traditional. A traditional work usually has no credit.</p> : null}
      {shown.length === 0 ? <p>No credits.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <CreditCard key={row.key} row={row} index={index} props={props} />
        ))}
      </ul>
      <AddRow list="credits" label="Add a credit" update={update} row={{ personId: null, personLabel: "", roleId: data.creditRoles[0]?.id ?? 0, versionId: null, passageId: null, kind: "AS_CREDITED", certainty: "CONFIRMED" }} />
    </Section>
  );
}

function SingerCard({ row, index, update }: { row: SingerRow; index: number; update: EditorProps["update"] }) {
  const set = (patch: Partial<SingerRow>) => update((d) => ({ ...d, singers: patchRow(d.singers, row.key, patch) }));
  return (
    <li className={CARD}>
      <PersonField label={`Singer ${index + 1}`} emptyText="Unknown: not Hunter, singer not known" personId={row.personId} personLabel={row.personLabel} onChange={set} />
      <RemoveRow list="singers" rowKey={row.key} label={`Remove singer ${index + 1}`} update={update} />
    </li>
  );
}

/** The default lead singers. A singer counts when in the lineup; with none, Hunter sings (item 33). */
export function SingersSection({ draft, update }: EditorProps) {
  const shown = draft.singers.filter((s) => !s.removed);
  return (
    <Section id="singers" title="Default singers">
      <p>A song may have several default lead singers. Each one sings it when that person is in the lineup. With none in the lineup, Hunter sings.</p>
      {shown.length === 0 ? <p>No default singers.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <SingerCard key={row.key} row={row} index={index} update={update} />
        ))}
      </ul>
      <AddRow list="singers" label="Add a default singer" update={update} row={{ personId: null, personLabel: "" }} />
    </Section>
  );
}
