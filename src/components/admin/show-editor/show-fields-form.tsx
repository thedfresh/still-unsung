"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";
import { SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import { isAbsentAt, setAbsent } from "@/lib/shows/draft-lineup";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { Choices } from "@/components/admin/ui/choice-select";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { HowSure } from "@/components/admin/ui/fact-line";
import { GroupsStartOpen, RecordGroup } from "@/components/admin/show-editor/record-group";
import { summaryWords } from "@/lib/data/wording/record-groups";
import { markClass, MarkWord, proposedClass, ProposedWord, SECTION_CARD, useEditor } from "./editor-context";
import { Cite } from "./cite";
import { RecordFooter } from "./record-footer";
import { DateFields, TimeFields } from "./show-time-fields";

const STATUS = SHOW_STATUS_OPTIONS.map((option) => [option.value, option.label] as const);

/**
 * The show's own fields: date and time, place and its name, billed as, the event, band, show type, status,
 * and whether Hunter performed. They write into the draft. Each is one compact line (HSA-361):
 * the label on the left, the control, how sure and the cite mark after it. The record footer
 * (HSA-351) closes the section: the public mark and the page text.
 */
export function ShowFieldsForm() {
  const { doc, update, marks, proposed, showTypes } = useEditor();
  const { fields: draft, placeNames: names, placeLabel, bandLabel } = doc.show;
  const mark = marks.get("show");
  const offer = proposed.marks.get("show");
  const set = (patch: Partial<ShowDraft>) => update((d) => ({ ...d, show: { ...d.show, fields: { ...d.show.fields, ...patch } } }));

  return (
    // Inside the group "The show" (HSA-503), the date, place and band start open: opening "The show" is asking for them.
    <GroupsStartOpen value>
    <RecordGroup id="show-fields" title="Date, place and band" summary={summaryWords([placeLabel, bandLabel, draft.billedAs])} changes={["show", "panels.show.citations"]}>
    <div className={`${SECTION_CARD} ${markClass(mark)} ${proposedClass(offer, mark)} flex flex-col gap-1 @split:px-2`}>
      <MarkWord kind={mark} />
      <ProposedWord kind={offer} />
      <DateFields draft={draft} set={set} cite={<Cite recordKey="show" name="the show" aspect="SHOW_DATE" />} />
      <TimeFields draft={draft} set={set} cite={<Cite recordKey="show" name="the show" aspect="SHOW_TIME" />} />
      <RecordPicker
        kind="place"
        label="Place"
        value={draft.placeId === null ? null : { id: draft.placeId, label: placeLabel ?? "" }}
        emptyText="No place"
        after={
          <>
            {draft.placeId !== null ? <HowSure fact="the place" value={draft.placeCertainty} onChange={(placeCertainty) => set({ placeCertainty })} /> : null}
            <Cite recordKey="show" name="the show" aspect="SHOW_PLACE" />
          </>
        }
        onChange={(choice) => {
          if (!choice) {
            update((d) => ({ ...d, show: { ...d.show, placeNames: [], placeLabel: null, fields: { ...d.show.fields, placeId: null, placeNameId: null } } }));
            return;
          }
          // A new place starts with its latest name (item 81).
          const list = choice.names ?? [];
          update((d) => ({
            ...d,
            show: { ...d.show, placeNames: list, placeLabel: choice.label, fields: { ...d.show.fields, placeId: choice.id, placeNameId: list.at(-1)?.id ?? null } },
          }));
        }}
        onNew={(text) => {
          // A place the save makes, with the typed name as its one name (HSA-335).
          const name = typedName(text);
          const placeNames = [{ id: NEW_RECORD_ID, label: name }];
          update((d) => ({ ...d, show: { ...d.show, placeNames, placeLabel: name, fields: { ...d.show.fields, placeId: NEW_RECORD_ID, placeNameId: NEW_RECORD_ID } } }));
        }}
      />
      {draft.placeId !== null ? (
        // No "+ New": a place's names are made on the place's own page.
        <ChoicePicker
          label="Place name used by this show"
          word="place name"
          noun="place name"
          value={draft.placeNameId === null ? null : String(draft.placeNameId)}
          choices={names.map((name) => ({ key: String(name.id), label: name.label }))}
          emptyText="No name picked"
          clearable={false}
          onPick={(key) => set({ placeNameId: key === null ? null : Number(key) })}
        />
      ) : null}
      <Line label="Billed as" htmlFor="show-billed-as" wideHint hint={<LineHint id="show-billed-hint">What a flyer printed, if it differs</LineHint>}>
        <input id="show-billed-as" value={draft.billedAs} aria-describedby="show-billed-hint" onChange={(e) => set({ billedAs: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`} />
        <Cite recordKey="show" name="the show" aspect="SHOW_BILLING" context="billed as" />
      </Line>
      <EventFields draft={draft} set={set} />
      <RecordPicker
        kind="band"
        label="Band"
        value={draft.bandId === null ? null : { id: draft.bandId, label: bandLabel ?? "" }}
        emptyText="No band"
        onChange={(choice) => update((d) => ({ ...d, show: { ...d.show, bandLabel: choice?.label ?? null, fields: { ...d.show.fields, bandId: choice?.id ?? null } } }))}
        // A band the save makes, with the typed name (HSA-335).
        onNew={(text) => update((d) => ({ ...d, show: { ...d.show, bandLabel: typedName(text), fields: { ...d.show.fields, bandId: NEW_RECORD_ID } } }))}
      />
      <Line label="Show type" htmlFor="show-type">
        <select
          id="show-type"
          value={draft.showTypeId}
          onChange={(e) => {
            const id = Number(e.target.value);
            const label = showTypes.find((type) => type.id === id)?.label ?? null;
            update((d) => ({ ...d, show: { ...d.show, showTypeLabel: label, fields: { ...d.show.fields, showTypeId: id } } }));
          }}
          className={COMPACT_INPUT_CLASS}
        >
          {showTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {type.label}
            </option>
          ))}
        </select>
      </Line>
      <Choices
        label="Status"
        options={STATUS}
        value={draft.status}
        onChange={(status) => set({ status })}
        after={
          <>
            <HowSure fact="the status" value={draft.statusCertainty} onChange={(statusCertainty) => set({ statusCertainty })} />
            <Cite recordKey="show" name="the show" aspect="SHOW_STATUS" />
          </>
        }
      />
      <HunterFields draft={draft} set={set} />
      <RecordFooter name="the show" value={draft} onChange={set} />
    </div>
    </RecordGroup>
    </GroupsStartOpen>
  );
}

type Patch = (patch: Partial<ShowDraft>) => void;

/**
 * The event the show was part of (item 147), on one line: its name, then its kind. There is no
 * event record: shows with the same name in one year are one event. The save keeps a kind only
 * with a name (rule 10).
 */
function EventFields({ draft, set }: { draft: ShowDraft; set: Patch }) {
  const { update, eventKinds } = useEditor();
  const pick = (value: string) => {
    const id = value === "" ? null : Number(value);
    const label = eventKinds.find((kind) => kind.id === id)?.label ?? null;
    update((d) => ({ ...d, show: { ...d.show, eventKindLabel: label, fields: { ...d.show.fields, eventKindId: id } } }));
  };
  return (
    <Line label="Event" htmlFor="show-event-name">
      <input id="show-event-name" value={draft.eventName} placeholder="As billed, no year" onChange={(e) => set({ eventName: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-0 min-w-12 flex-1`} />
      <select aria-label="Event kind" value={draft.eventKindId ?? ""} onChange={(e) => pick(e.target.value)} className={`${COMPACT_INPUT_CLASS} w-24`}>
        <option value="">No kind</option>
        {eventKinds.map((kind) => (
          <option key={kind.id} value={kind.id}>
            {kind.label}
          </option>
        ))}
      </select>
    </Line>
  );
}

/**
 * "Did Hunter perform":no is Hunter's absent entry in the lineup for the show (item 127), the
 * same entry the lineup section marks, so the two always agree. How sure writes item 65.
 */
function HunterFields({ draft, set }: { draft: ShowDraft; set: (patch: Partial<ShowDraft>) => void }) {
  const { doc, update, pending, hunter } = useEditor();
  if (!hunter) return <p>Did Hunter perform: the archive has no person record for Robert Hunter yet.</p>;
  const absent = isAbsentAt(doc, "show", hunter.id);
  const choose = (performed: boolean) => update((d) => setAbsent(d, "show", hunter, !performed));
  const answers = [
    { text: "Yes", checked: !absent, performed: true },
    { text: "No", checked: absent, performed: false },
  ];
  return (
    <div role="group" aria-labelledby="hunter-performed">
      <Line
        label="Did Hunter perform?"
        labelId="hunter-performed"
        wideHint hint={<LineHint>No marks Hunter absent in the lineup for the show. The show page then says &ldquo;Hunter did not perform at this show&rdquo;, and the show is not counted in the totals.</LineHint>}
      >
        {answers.map((answer) => (
          <label key={answer.text} className={COMPACT_CHOICE_CLASS}>
            <input type="radio" name="hunter-performed" className={COMPACT_CHOICE_INPUT_CLASS} disabled={pending} checked={answer.checked} onChange={() => choose(answer.performed)} />
            {answer.text}
          </label>
        ))}
        <HowSure fact="Hunter's part" value={draft.hunterCertainty} onChange={(hunterCertainty) => set({ hunterCertainty })} />
        <Cite recordKey="show" name="the show" aspect="SHOW_HUNTER_PERFORMED" />
      </Line>
    </div>
  );
}
