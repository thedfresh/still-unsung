"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import type { CreditRow, SingerRow } from "@/lib/works/edit-types";
import { AddRow, CARD, CERTAINTIES, choiceOptions, patchRow, RemoveRow, SelectField, Section } from "./controls";
import type { EditorProps } from "./editor-props";

function CreditCard({ row, index, props }: { row: CreditRow; index: number; props: EditorProps }) {
  const { update, data } = props;
  const set = (patch: Partial<CreditRow>) => update((d) => ({ ...d, credits: patchRow(d.credits, row.key, patch) }));
  return (
    <li className={CARD}>
      <RecordPicker
        kind="person"
        label={`Person of credit ${index + 1}`}
        emptyText="No person yet"
        clearable={false}
        value={row.personId === null ? null : { id: row.personId, label: row.personLabel }}
        onChange={(choice) => set({ personId: choice?.id ?? null, personLabel: choice?.label ?? "" })}
      />
      <SelectField label={`Role of credit ${index + 1}`} value={String(row.roleId)} onChange={(v) => set({ roleId: Number(v) })} options={choiceOptions(data.creditRoles)} />
      <SelectField
        label={`Credit ${index + 1} is`}
        value={row.kind}
        onChange={(kind) => set({ kind })}
        options={[
          ["AS_CREDITED", "As credited"],
          ["ATTRIBUTED", "Attributed"],
        ]}
      />
      <SelectField label={`How sure is credit ${index + 1}`} value={row.certainty} onChange={(certainty) => set({ certainty })} options={CERTAINTIES} />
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
      <AddRow list="credits" label="Add a credit" update={update} row={{ personId: null, personLabel: "", roleId: data.creditRoles[0]?.id ?? 0, kind: "AS_CREDITED", certainty: "CONFIRMED" }} />
    </Section>
  );
}

function SingerCard({ row, index, update }: { row: SingerRow; index: number; update: EditorProps["update"] }) {
  const set = (patch: Partial<SingerRow>) => update((d) => ({ ...d, singers: patchRow(d.singers, row.key, patch) }));
  return (
    <li className={CARD}>
      <RecordPicker
        kind="person"
        label={`Singer ${index + 1}`}
        emptyText="Unknown: not Hunter, singer not known"
        value={row.personId === null ? null : { id: row.personId, label: row.personLabel }}
        onChange={(choice) => set({ personId: choice?.id ?? null, personLabel: choice?.label ?? "" })}
      />
      <RemoveRow list="singers" rowKey={row.key} label={`Remove singer ${index + 1}`} update={update} />
    </li>
  );
}

/** The default lead singers. A singer counts when in the lineup; with none, Hunter sings (item 33). */
export function SingersSection({ draft, update }: EditorProps) {
  const shown = draft.singers.filter((s) => !s.removed);
  return (
    <Section id="singers" title="Default singers">
      <p>The lead singer when this person is in the lineup. With no default singer, Hunter sings.</p>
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
