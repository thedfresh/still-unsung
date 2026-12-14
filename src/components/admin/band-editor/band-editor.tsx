"use client";

import { RecordEditor, type EditorPageProps } from "@/components/admin/record-editor/record-editor";
import type { BandDraft, BandEditData, BandFields } from "@/lib/bands/edit-types";
import { buildBandEdits } from "@/lib/bands/band-edits";
import { newPeopleOf } from "@/lib/people/new-person";
import { CheckField, Section, SlugField, TextField, useFieldBox, type Update } from "@/components/admin/record-editor/controls";
import { Members } from "./members";
import { SourcesCard } from "@/components/admin/record-editor/panel-links";
import { NotesCard, PageTextCard } from "@/components/admin/record-editor/panel-text";
import { roleHead } from "@/components/admin/record-editor/role-list";
import { CardRow } from "@/components/admin/ui/record-shell";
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
    <Section id="fields" title="What it is" half>
      <div className={useFieldBox()}>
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
    <Section id="over-time" title="Who was in the band over time" kind="played">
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

/**
 * The band editor, in the record shell (HSA-527), with the band's colour on its list card's
 * header. The list card lists the band's shows first, oldest first, then where else it appears
 * (HSA-536). The panel holds the band's facts, its members, who was in the band over time, then
 * the page text, the largest card of the text part, with the Notes and Sources cards.
 */
export function BandEditor(props: EditorPageProps<BandEditData>) {
  const { data } = props;
  return (
    <RecordEditor
      kind="band"
      {...props}
      build={(rev, base, work) => buildBandEdits(data.id, rev, base, work, { shows: data.shows, hunterId: data.hunterId })}
      citationsOf={(draft) => [...draft.citations, ...draft.members.flatMap((row) => row.citations)]}
      peopleOf={(draft) => newPeopleOf(draft.members.filter((row) => !row.removed).map((row) => ({ id: row.personId, label: row.personLabel })))}
      head={{
        ...roleHead(data),
        tone: { band: data.theme },
        aboutNote: "members, page text",
        type: "Band",
        noun: "band",
        listPath: "/admin/bands",
        navNoun: "band",
      }}
    >
      {(sections) => (
        <>
          <Basics {...sections} />
          <Members {...sections} />
          <OverTime data={data} />
          <PageTextCard {...sections} noun="band" />
          <CardRow>
            <NotesCard {...sections} />
            <SourcesCard {...sections} noun="band" />
          </CardRow>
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
