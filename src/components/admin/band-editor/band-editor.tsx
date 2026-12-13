"use client";

import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import type { BandDraft, BandEditData, BandFields, MemberRow } from "@/lib/bands/edit-types";
import { buildBandEdits } from "@/lib/bands/band-edits";
import { AddRow, CARD, CERTAINTIES, CheckField, DateFields, patchRow, RemoveRow, SelectField, Section, SlugField, TextField, type Update } from "@/components/admin/record-editor/controls";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { PANEL_JUMP, PanelSections } from "@/components/admin/record-editor/panel-sections";
import type { JumpSection } from "@/components/admin/record-editor/record-frame";
import type { ReactNode } from "react";
import { billedAtWords, publicPillWords } from "@/lib/data/wording";
import type { Choice } from "@/lib/records/edit-types";
import { PartCitations } from "@/components/admin/record-editor/panel-links";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { TextLink } from "@/components/admin/ui/components";
import { MembersStrip } from "./strip";
import { newPeopleOf, newPersonNamed } from "@/lib/people/new-person";
import { outsideMembersWords, undatedMemberWords } from "@/lib/data/wording/bands";
import { NO_DATE } from "@/lib/records/edit-values";
import type { CitationRow } from "@/lib/records/edit-types";

interface Props {
  draft: BandDraft;
  update: Update<BandDraft>;
  data: BandEditData;
}

/** A membership has one kind of citation: of the whole fact, so the form has no aspect to choose. */
const MEMBERSHIP_ASPECTS: Array<[string, string]> = [["", "The membership"]];

function Basics({ draft, update }: Props) {
  const set = (patch: Partial<BandFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  return (
    <Section id="fields" title="What it is">
      <div className={CARD}>
        <TextField label="Name" value={fields.name} onChange={(name) => set({ name })} />
        <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
        <TextField label="Display name" value={fields.displayName} onChange={(displayName) => set({ displayName })} hint="Shown instead of the name when it is set. Leave it empty for none." />
        <CheckField label="Hunter's own band" checked={fields.isHunterBand} onChange={(isHunterBand) => set({ isHunterBand })} />
      </div>
    </Section>
  );
}

/** The citations of one member: a membership is its own record, so a new member gets them after its save. */
function MemberCitations({ row, index, update }: { row: MemberRow; index: number; update: Update<BandDraft> }) {
  if (row.id === null) return <p className="text-small text-muted">Save the new member first. Then cite a source for the membership.</p>;
  const part: Update<{ citations: CitationRow[] }> = (change) => update((d) => ({ ...d, members: d.members.map((m) => (m.key === row.key ? { ...m, ...change({ citations: m.citations }) } : m)) }));
  const shown = row.citations.filter((c) => !c.removed);
  return (
    <details className="flex flex-col gap-3">
      <summary className="cursor-pointer text-small font-semibold">
        Citations of member {index + 1} ({shown.length})
      </summary>
      <div className="mt-3 flex flex-col gap-3">
        <PartCitations rows={row.citations} noun={`member ${index + 1}`} update={part} aspects={MEMBERSHIP_ASPECTS} />
      </div>
    </details>
  );
}

function MemberCard({ row, index, props }: { row: MemberRow; index: number; props: Props }) {
  const { update, data } = props;
  const set = (patch: Partial<MemberRow>) => update((d) => ({ ...d, members: patchRow(d.members, row.key, patch) }));
  // A person made here (item 152): the same typed name in two members is one new person.
  const makeNew = (name: string) =>
    update((d) => {
      const person = newPersonNamed(name, newPeopleOf(d.members.filter((m) => !m.removed).map((m) => ({ id: m.personId, label: m.personLabel }))));
      return { ...d, members: patchRow(d.members, row.key, { personId: person.id, personLabel: person.label }) };
    });
  const tag = ` of member ${index + 1}`;
  return (
    <li className={CARD}>
      <PersonField label={`Person of member ${index + 1}`} emptyText="No person yet" clearable={false} personId={row.personId} personLabel={row.personLabel} onChange={set} onNew={makeNew} />
      <DateFields date={row.date} onChange={(date) => set({ date })} tag={tag} />
      <SelectField label={`How sure is the membership${tag}`} value={row.certainty} onChange={(certainty) => set({ certainty })} options={CERTAINTIES} />
      <CheckField label={`Member ${index + 1} sings`} checked={row.sings} onChange={(sings) => set({ sings })} />
      <InstrumentChecks
        legend={`Instruments of member ${index + 1}`}
        choices={data.instrumentChoices}
        picks={row.instruments}
        stored={data.draft.members.find((m) => m.key === row.key)?.instruments ?? []}
        suggested={row.personId === null ? [] : (data.personInstruments[row.personId] ?? [])}
        onChange={(instruments) => set({ instruments })}
      />
      <MemberCitations row={row} index={index} update={update} />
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
      <AddRow list="members" label="Add a member" update={props.update} row={{ personId: null, personLabel: "", date: NO_DATE, certainty: "CONFIRMED", sings: false, instruments: [], citations: [] }} />
    </Section>
  );
}

/** Who was in the band over time, and what the saved members leave open. */
function OverTime({ data }: { data: BandEditData }) {
  const { strip, outside, undated } = data;
  return (
    <Section id="over-time" title="Who was in the band over time">
      <p className="text-small text-muted">Drawn from the saved members. Save a change to see it here.</p>
      {strip ? <MembersStrip strip={strip} /> : <p>No member has dates yet.</p>}
      <h3 className="text-lg font-semibold">Checks</h3>
      {outside.count === 0 && undated.length === 0 ? <p>Every show has a member whose dates reach it, and every member has dates.</p> : null}
      {outside.count > 0 ? (
        <div>
          <p>{outsideMembersWords(outside.count)}</p>
          <ul className="list-disc pl-6">
            {outside.shows.map((show) => (
              <li key={show.id}>
                <TextLink href={show.href}>
                  Show of {show.label}
                </TextLink>
              </li>
            ))}
          </ul>
          {outside.count > outside.shows.length ? (
            <p>
              <TextLink href={data.showsHref}>Open the list of all {data.showCount} shows of the band</TextLink>
            </p>
          ) : null}
        </div>
      ) : null}
      {undated.length > 0 ? (
        <ul className="list-disc pl-6">
          {undated.map((name, index) => (
            <li key={`${name}-${index}`}>{undatedMemberWords(name)}</li>
          ))}
        </ul>
      ) : null}
      <p className="text-small text-muted">The review of a change to the members says how many shows it gives another lineup.</p>
    </Section>
  );
}

/** The band's shows, a count for each year, with a link to the list. */
function ShowsByYear({ data }: { data: BandEditData }) {
  return (
    <div>
      <h3 className="text-lg font-semibold">Shows by year</h3>
      {data.showsByYear.length === 0 ? (
        <p>The band has no shows.</p>
      ) : (
        <ul className="list-disc pl-6">
          {data.showsByYear.map((row) => (
            <li key={row.year ?? "none"}>
              {row.year ?? "Year not known"}: {row.count} {row.count === 1 ? "show" : "shows"}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The jump bar of the band editor, in the order of its cards. */
export const BAND_SECTIONS: JumpSection[] = [
  { id: "fields", label: "What it is" },
  { id: "members", label: "Members" },
  { id: "over-time", label: "Who was in the band over time" },
  ...PANEL_JUMP,
];

const linkOf = (band: Choice | null) => (band ? { href: `/admin/bands/${band.id}`, label: band.label } : null);

/** The band editor, in the record frame (HSA-449). */
export function BandEditor({ merged, ...props }: RecordEditorProps<BandEditData> & { merged?: ReactNode }) {
  const { data } = props;
  return (
    <RecordEditor
      kind="band"
      {...props}
      build={(rev, base, work) => buildBandEdits(data.id, rev, base, work, { shows: data.shows, hunterId: data.hunterId })}
      head={{
        kind: "Band",
        name: data.name,
        pills: [publicPillWords(data.draft.fields.publicMark), billedAtWords(data.showCount)],
        type: "Band",
        noun: "band",
        listPath: "/admin/bands",
        id: data.id,
        navLabel: "Bands in the bands list's order",
        navNoun: "band",
        previous: linkOf(data.neighbours.previous),
        next: linkOf(data.neighbours.next),
        publicHref: data.publicHref,
        sections: BAND_SECTIONS,
        recent: props.recent,
        merged,
      }}
    >
      {(sections) => (
        <>
          <Basics {...sections} />
          <Members {...sections} />
          <OverTime data={data} />
          <PanelSections {...sections} />
          <FactsSection data={data} record="band">
            <p>
              <TextLink href={data.showsHref}>
                Billed at {data.showCount} {data.showCount === 1 ? "show" : "shows"}, open the list
              </TextLink>
            </p>
            <ShowsByYear data={data} />
            <FactList label="Works written for the band" items={data.worksWrittenFor} empty="No works were written for the band." />
          </FactsSection>
        </>
      )}
    </RecordEditor>
  );
}
