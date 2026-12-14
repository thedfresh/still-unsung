"use client";

import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import type { BandDraft, BandEditData, BandFields } from "@/lib/bands/edit-types";
import { buildBandEdits } from "@/lib/bands/band-edits";
import { newPeopleOf } from "@/lib/people/new-person";
import { CheckField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { WholeRecordCite } from "@/components/admin/record-editor/record-cite";
import { Members } from "./members";
import { PanelSections } from "@/components/admin/record-editor/panel-sections";
import { countPart, summaryWords } from "@/lib/data/wording/record-groups";
import { billedAtWords, privatePillWords } from "@/lib/data/wording";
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
    <Section id="fields" title="What it is" summary={summaryWords([fields.name, fields.isHunterBand ? "Hunter's own band" : null])}>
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
    <Section
      id="over-time"
      title="Who was in the band over time"
      summary={summaryWords([outside.count === 0 && undated.length === 0 ? "No open checks" : null, countPart("Shows outside every member's dates", outside.count), countPart("Members with no dates", undated.length)])}
    >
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

/** The band editor, in the record frame (HSA-449), with the band's stripe on its header (HSA-516). */
export function BandEditor({ merged, steps, ...props }: EditorPageProps<BandEditData>) {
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
        stripe: data.stripe,
        type: "Band",
        noun: "band",
        listPath: "/admin/bands",
        id: data.id,
        navNoun: "band",
        steps,
        publicHref: data.publicHref,
        changes: data.changes,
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
          <FactsSection data={data} record="band" summary={[billedAtWords(data.showCount), countPart("Works written for the band", data.worksWrittenFor.length)]}>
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
