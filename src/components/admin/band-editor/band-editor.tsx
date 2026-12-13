"use client";

import { RecordEditor, type RecordEditorProps } from "@/components/admin/record-editor/record-editor";
import type { BandDraft, BandEditData, BandFields } from "@/lib/bands/edit-types";
import { buildBandEdits } from "@/lib/bands/band-edits";
import { newPeopleOf } from "@/lib/people/new-person";
import { CheckField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { Members } from "./members";
import { PANEL_JUMP, PanelSections } from "@/components/admin/record-editor/panel-sections";
import type { JumpSection } from "@/components/admin/record-editor/record-frame";
import type { ReactNode } from "react";
import { billedAtWords, privatePillWords } from "@/lib/data/wording";
import type { Choice } from "@/lib/records/edit-types";
import { FactList, FactsSection } from "@/components/admin/record-editor/facts-section";
import { TextLink } from "@/components/admin/ui/components";
import { MembersStrip } from "./strip";
import { outsideMembersWords, undatedMemberWords } from "@/lib/data/wording/bands";

interface Props {
  draft: BandDraft;
  update: Update<BandDraft>;
  data: BandEditData;
}

function Basics({ draft, update }: Props) {
  const set = (patch: Partial<BandFields>) => update((d) => ({ ...d, fields: { ...d.fields, ...patch } }));
  const { fields } = draft;
  return (
    <Section id="fields" title="What it is">
      <div className={useFieldBox()}>
        <WholeRecordCite noun="band" draft={draft} update={update} />
        <TextField label="Name" value={fields.name} onChange={(name) => set({ name })} />
        <SlugField value={fields.slug ?? ""} onChange={(slug) => set({ slug })} />
        <TextField label="Display name" value={fields.displayName} onChange={(displayName) => set({ displayName })} hint="Shown instead of the name when it is set. Leave it empty for none." />
        <CheckField label="Hunter's own band" checked={fields.isHunterBand} onChange={(isHunterBand) => set({ isHunterBand })} />
      </div>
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
      citationsOf={(draft) => [...draft.citations, ...draft.members.flatMap((row) => row.citations)]}
      peopleOf={(draft) => newPeopleOf(draft.members.filter((row) => !row.removed).map((row) => ({ id: row.personId, label: row.personLabel })))}
      head={{
        kind: "Band",
        name: data.name,
        pills: [...privatePillWords(data.draft.fields.publicMark), billedAtWords(data.showCount)],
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
