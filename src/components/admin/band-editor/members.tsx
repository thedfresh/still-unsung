"use client";

import { useContext, useRef } from "react";
import type { CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { AddRow, CheckField, DateEndBoxes, dropRow, patchRow, Section, TextField, type Update } from "@/components/admin/record-editor/controls";
import { HowSure } from "@/components/admin/ui/fact-line";
import { InstrumentChecks } from "@/components/admin/record-editor/instrument-checks";
import { PersonField } from "@/components/admin/record-editor/person-field";
import { SaveRefusal } from "@/components/admin/record-editor/row-more";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { useRowChanges, useSavedDraft } from "@/components/admin/record-editor/record-editor";
import type { BandDraft, BandEditData, MemberRow } from "@/lib/bands/edit-types";
import { memberNames, pickMember } from "@/lib/bands/band-edits";
import { RecordCiteMark, useNewPerson } from "@/components/admin/record-editor/record-cite";
import { newPeopleOf } from "@/lib/people/new-person";
import { dateParts, NO_DATE } from "@/lib/records/edit-values";
import type { DateText } from "@/lib/records/edit-types";
import { citationEdits } from "@/lib/records/panel-edits";
import { memberLineWords, memberName } from "@/lib/data/wording/bands";
import { countNote } from "@/lib/data/wording/record-groups";

interface Props {
  draft: BandDraft;
  update: Update<BandDraft>;
  data: BandEditData;
}

/** One end of a membership: when the person joined or left, as year, month and day, each labelled with the person's name. */
function DateEnd({ legend, verb, date, end, onChange }: { legend: string; verb: string; date: DateText; end: boolean; onChange: (date: DateText) => void }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="mb-1 text-small font-semibold">{legend}</legend>
      <DateEndBoxes date={date} end={end} tag={` ${verb}`} onChange={onChange} />
    </fieldset>
  );
}

/** The fields of an opened member, each labelled with the member's name ("When Robert Hunter joined"). */
function MemberFields({ row, name, props, makeNew }: { row: MemberRow; name: string; props: Props; makeNew: (typed: string) => void }) {
  const { update, data } = props;
  const set = (patch: Partial<MemberRow>) => update((d) => ({ ...d, members: patchRow(d.members, row.key, patch) }));
  const setDate = (patch: Partial<DateText>) => set({ date: { ...row.date, ...patch } });
  return (
    <>
      <PersonField
        label={`Who ${name} is`}
        emptyText="No person yet"
        clearable={false}
        personId={row.personId}
        personLabel={row.personLabel}
        // A new member starts with the person's default instruments (HSA-553).
        onChange={(person) => update((d) => ({ ...d, members: d.members.map((m) => (m.key === row.key ? pickMember(m, person, data.personInstruments) : m)) }))}
        onNew={makeNew}
      />
      <div className="grid min-w-0 gap-3 @2xl:grid-cols-2">
        <DateEnd legend={`When ${name} joined`} verb={`${name} joined`} date={row.date} end={false} onChange={(date) => set({ date })} />
        <DateEnd legend={`When ${name} left`} verb={`${name} left`} date={row.date} end onChange={(date) => set({ date })} />
      </div>
      <div className="grid min-w-0 items-end gap-3 @2xl:grid-cols-2">
        <TextField label="Joined, as the source words it" value={row.date.asWritten} onChange={(asWritten) => setDate({ asWritten })} hint="For example: spring of 1977." />
        <div className="flex min-h-11 flex-wrap items-end gap-x-4">
          <HowSure fact={`the dates ${name} joined and left`} value={row.date.certainty} onChange={(certainty) => setDate({ certainty })} />
          <HowSure fact={`the membership of ${name}`} value={row.certainty} onChange={(certainty) => set({ certainty })} />
        </div>
      </div>
      <InstrumentChecks
        legend="Plays"
        choices={data.instrumentChoices}
        picks={row.instruments}
        stored={data.draft.members.find((m) => m.key === row.key)?.instruments ?? []}
        suggested={row.personId === null ? [] : (data.personInstruments[row.personId] ?? [])}
        onChange={(instruments) => set({ instruments })}
      />
      <CheckField label={`${name} sings`} checked={row.sings} onChange={(sings) => set({ sings })} />
    </>
  );
}

/**
 * One member (HSA-536), named by the person: "Robert Hunter · vocals, guitar · 1977–1978 ›". A
 * tap opens the fields in place, each labelled with that name. The cite mark by the line cites the
 * membership: a membership is its own record, so a new member has none until its save.
 */
function MemberLine({ row, name, index, count, props }: { row: MemberRow; name: string; index: number; count: number; props: Props }) {
  const { update, data } = props;
  const refusal = useContext(SaveRefusal);
  const newPerson = useNewPerson();
  // A person made here (item 152): the same typed name in two members is one new person.
  const makeNew = (typed: string) =>
    update((d) => {
      const person = newPerson(typed, newPeopleOf(d.members.filter((m) => !m.removed).map((m) => ({ id: m.personId, label: m.personLabel }))));
      return { ...d, members: patchRow(d.members, row.key, { personId: person.id, personLabel: person.label }) };
    });
  const cite = useRef<CiteMarkHandle>(null);
  const plays = row.instruments.flatMap((pick) => data.instrumentChoices.find((choice) => choice.id === pick.instrumentId)?.label ?? []);
  return (
    <ListRow
      rowKey={row.key}
      name={name}
      index={index}
      count={count}
      lineSummary
      onDelete={() => update((d) => ({ ...d, members: dropRow(d.members, row.key) }))}
      // A new member has no record to cite until its save.
      onCite={row.id === null ? undefined : () => cite.current?.cite()}
      summary={memberLineWords({ personLabel: row.personLabel, instruments: plays, year: row.date.year, endYear: row.date.endYear, sings: row.sings })}
      refused={(() => {
        const found: string[] = [];
        dateParts(row.date, found, "");
        citationEdits(row.id ?? 0, { citations: [] }, row, found);
        return row.personId === null || (found.length > 0 && refusal !== "");
      })()}
      details={<MemberFields row={row} name={name} props={props} makeNew={makeNew} />}
    >
      <RecordCiteMark
        handle={cite}
        name={name}
        rows={row.id === null ? undefined : row.citations}
        change={(edit) => update((d) => ({ ...d, members: d.members.map((m) => (m.key === row.key ? { ...m, citations: edit(m.citations) } : m)) }))}
      />
    </ListRow>
  );
}

/** The band's members: a lineup entry at band level for each, with dates, instruments, who sings and how sure. */
export function Members(props: Props) {
  const shown = props.draft.members.filter((m) => !m.removed);
  // A person who is a member twice is named by the saved years, so the label holds still while a year is typed (HSA-541).
  const savedDates = new Map((useSavedDraft<BandDraft>()?.members ?? []).map((m) => [m.key, m.date]));
  const names = memberNames(props.draft.members, (row) => savedDates.get(row.key) ?? row.date);
  return (
    <Section id="members" title="Members" kind="played" note={countNote(shown.length, "member")}>
      <p>A date range says when the person was in the band. With no dates, the person was a member throughout. Robert Hunter is a member of every show of his own bands.</p>
      {shown.length === 0 ? <p>No members.</p> : null}
      <RowList changes={useRowChanges(props.draft, (d) => d.members)}>
        {shown.map((row, index) => (
          <MemberLine key={row.key} row={row} name={names.get(row.key) ?? memberName(row.personLabel)} index={index} count={shown.length} props={props} />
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
