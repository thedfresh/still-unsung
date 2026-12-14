"use client";

import { useContext, useRef } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { AddRow, CheckField, DateLine, DateMore, dropRow, patchRow, Section, type Update } from "@/components/admin/record-editor/controls";
import { HowSure } from "@/components/admin/ui/fact-line";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import type { BandDraft, BandEditData, MemberRow } from "@/lib/bands/edit-types";
import { RecordCiteMark, useNewPerson } from "@/components/admin/record-editor/record-cite";
import { newPeopleOf } from "@/lib/people/new-person";
import { dateParts, NO_DATE } from "@/lib/records/edit-values";
import { citationEdits } from "@/lib/records/panel-edits";
import { memberSummaryWords } from "@/lib/data/wording";
import { namesPart, summaryWords, typedYear, yearSpanPart } from "@/lib/data/wording/record-groups";

interface Props {
  draft: BandDraft;
  update: Update<BandDraft>;
  data: BandEditData;
}

/**
 * One member, in one line (HSA-449): the person, the dates, how sure the membership is and who
 * sings. The cite mark by "how sure" cites the membership: a membership is its own record, so a
 * new member has none until its save. The ⋯ opens the full date and the instruments in place.
 */
function MemberLine({ row, index, count, props }: { row: MemberRow; index: number; count: number; props: Props }) {
  const { update, data } = props;
  const refusal = useContext(SaveRefusal);
  const newPerson = useNewPerson();
  const set = (patch: Partial<MemberRow>) => update((d) => ({ ...d, members: patchRow(d.members, row.key, patch) }));
  // A person made here (item 152): the same typed name in two members is one new person.
  const makeNew = (name: string) =>
    update((d) => {
      const person = newPerson(name, newPeopleOf(d.members.filter((m) => !m.removed).map((m) => ({ id: m.personId, label: m.personLabel }))));
      return {
        ...d,
        members: patchRow(d.members, row.key, {
          personId: person.id,
          personLabel: person.label,
        }),
      };
    });
  const tag = ` of member ${index + 1}`;
  const cite = useRef<CiteMarkHandle>(null);
  return (
    <ListRow
      rowKey={row.key}
      name={`member ${index + 1}`}
      index={index}
      count={count}
      onDelete={() => update((d) => ({ ...d, members: dropRow(d.members, row.key) }))}
      // A new member has no record to cite until its save.
      onCite={row.id === null ? undefined : () => cite.current?.cite()}
      summary={memberSummaryWords({
        month: row.date.month,
        day: row.date.day,
        endMonth: row.date.endMonth,
        endDay: row.date.endDay,
        instruments: row.instruments.length,
        citations: row.citations.filter((c) => !c.removed).length,
      })}
      refused={(() => {
        const found: string[] = [];
        dateParts(row.date, found, "");
        citationEdits(row.id ?? 0, { citations: [] }, row, found);
        return found.length > 0 && refusal !== "";
      })()}
      details={
        <>
          <DateMore date={row.date} onChange={(date) => set({ date })} tag={tag} />
          <InstrumentChecks
            legend={`Instruments of member ${index + 1}`}
            choices={data.instrumentChoices}
            picks={row.instruments}
            stored={data.draft.members.find((m) => m.key === row.key)?.instruments ?? []}
            suggested={row.personId === null ? [] : (data.personInstruments[row.personId] ?? [])}
            onChange={(instruments) => set({ instruments })}
          />
        </>
      }
    >
      <div className="min-w-48 flex-1">
        <PersonField label={`Person of member ${index + 1}`} emptyText="No person yet" clearable={false} personId={row.personId} personLabel={row.personLabel} onChange={set} onNew={makeNew} />
      </div>
      <DateLine date={row.date} onChange={(date) => set({ date })} tag={tag} />
      <div className="flex min-h-11 min-w-0 items-end">
        <HowSure fact={`the membership${tag}`} value={row.certainty} onChange={(certainty) => set({ certainty })} />
        <RecordCiteMark
          handle={cite}
          name={`member ${index + 1}`}
          rows={row.id === null ? undefined : row.citations}
          change={(edit) => update((d) => ({ ...d, members: d.members.map((m) => (m.key === row.key ? { ...m, citations: edit(m.citations) } : m)) }))}
        />
      </div>
      <div className="flex min-h-11 items-center">
        <CheckField label={`Member ${index + 1} sings`} checked={row.sings} onChange={(sings) => set({ sings })} />
      </div>
    </ListRow>
  );
}

/** The band's members: a lineup entry at band level for each, with dates, instruments, who sings and how sure. */
export function Members(props: Props) {
  const shown = props.draft.members.filter((m) => !m.removed);
  const years = shown.flatMap((m) => [typedYear(m.date.year), typedYear(m.date.endYear)]);
  return (
    <Section id="members" title="Members" summary={summaryWords([namesPart("Members", shown.map((m) => m.personLabel)), yearSpanPart(years)])} changes={["members"]}>
      <p>A date range says when the person was in the band. With no dates, the person was a member throughout. Robert Hunter is a member of every show of his own bands.</p>
      {shown.length === 0 ? <p>No members.</p> : null}
      <RowList>
        {shown.map((row, index) => (
          <MemberLine key={row.key} row={row} index={index} count={shown.length} props={props} />
        ))}
      </RowList>
      <AddRow
        list="members"
        label="Add a member"
        update={props.update}
        row={{
          personId: null,
          personLabel: "",
          date: NO_DATE,
          certainty: "CONFIRMED",
          sings: false,
          instruments: [],
          citations: [],
        }}
      />
    </Section>
  );
}
