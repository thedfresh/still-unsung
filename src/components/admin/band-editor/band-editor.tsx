"use client";

import { useState } from "react";
import type { BandDraft, BandEditData, BandFields, MemberRow } from "@/lib/bands/edit-types";
import { buildBandEdits } from "@/lib/bands/band-edits";
import { AddRow, CARD, CERTAINTIES, CheckField, DateFields, patchRow, RemoveRow, SelectField, Section, TextField, type Update } from "@/components/admin/record-editor/controls";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { EditorForm } from "@/components/admin/record-editor/editor-form";
import { TextLink } from "@/components/admin/ui/components";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { NO_DATE } from "@/lib/records/edit-values";

interface Props {
  draft: BandDraft;
  update: Update<BandDraft>;
  data: BandEditData;
}

function Basics({ draft, update }: Props) {
  const set = (patch: Partial<BandFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  return (
    <Section id="fields" title="The band">
      <div className={CARD}>
        <TextField label="Name" value={fields.name} onChange={(name) => set({ name })} />
        <TextField label="Display name" value={fields.displayName} onChange={(displayName) => set({ displayName })} hint="Shown instead of the name when it is set. Leave it empty for none." />
        <CheckField label="Hunter's own band" checked={fields.isHunterBand} onChange={(isHunterBand) => set({ isHunterBand })} />
      </div>
    </Section>
  );
}

function MemberCard({ row, index, props }: { row: MemberRow; index: number; props: Props }) {
  const { update, data } = props;
  const set = (patch: Partial<MemberRow>) => update((d) => ({ ...d, members: patchRow(d.members, row.key, patch) }));
  const tag = ` of member ${index + 1}`;
  return (
    <li className={CARD}>
      <PersonField label={`Person of member ${index + 1}`} emptyText="No person yet" clearable={false} personId={row.personId} personLabel={row.personLabel} onChange={set} />
      <DateFields date={row.date} onChange={(date) => set({ date })} tag={tag} />
      <SelectField label={`How sure is the membership${tag}`} value={row.certainty} onChange={(certainty) => set({ certainty })} options={CERTAINTIES} />
      <CheckField label={`Member ${index + 1} sings`} checked={row.sings} onChange={(sings) => set({ sings })} />
      <InstrumentChecks
        legend={`Instruments of member ${index + 1}`}
        choices={data.instrumentChoices}
        picks={row.instruments}
        stored={data.draft.members.find((m) => m.key === row.key)?.instruments ?? []}
        onChange={(instruments) => set({ instruments })}
      />
      <RemoveRow list="members" rowKey={row.key} label={`Remove member ${index + 1}`} update={update} />
    </li>
  );
}

/** The band's members: a lineup entry at band level for each, with dates, instruments, who sings and how sure. */
function Members(props: Props) {
  const shown = props.draft.members.filter((m) => !m.removed);
  return (
    <Section id="members" title="Members">
      <p>A date range says when the person was in the band. With no dates, the person was a member throughout. Robert Hunter is a member of every show of his own bands.</p>
      {shown.length === 0 ? <p>No members.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <MemberCard key={row.key} row={row} index={index} props={props} />
        ))}
      </ul>
      <AddRow list="members" label="Add a member" update={props.update} row={{ personId: null, personLabel: "", date: NO_DATE, certainty: "CONFIRMED", sings: false, instruments: [] }} />
    </Section>
  );
}

function Form({ data, recent }: { data: BandEditData; recent: RecentEvidence[] }) {
  const [draft, setDraft] = useState<BandDraft>(data.draft);
  const props = { draft, update: setDraft, data };
  return (
    <EditorForm build={() => buildBandEdits(data.id, data.rev, data.draft, draft)} recent={recent}>
      <Basics {...props} />
      <Members {...props} />
      <PanelSections {...props} />
      <FactsSection data={data} record="band">
        <p>
          <TextLink href={data.showsHref}>Shows of this band</TextLink>
        </p>
        <FactList label="Works written for the band" items={data.worksWrittenFor} empty="No works were written for the band." />
      </FactsSection>
    </EditorForm>
  );
}

/** The band editor. It starts over from the stored band after each save, so the form holds the new `rev` values. */
export function BandEditor({ data, recent }: { data: BandEditData; recent: RecentEvidence[] }) {
  return <Form key={JSON.stringify(data.draft) + data.rev} data={data} recent={recent} />;
}
