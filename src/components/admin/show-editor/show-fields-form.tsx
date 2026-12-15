"use client";

import type { ReactNode } from "react";
import { RecordPicker } from "@/components/admin/record-picker";
import { PublicChoice } from "@/components/admin/record-editor/panel-text";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";
import { mainPlaceName } from "@/lib/data/labels/main-place-name";
import { SHOW_STATUS_OPTIONS } from "@/lib/data/wording/review";
import { NEW_RECORD_ID, typedName } from "@/lib/records/new-records";
import { isAbsentAt, setAbsent } from "@/lib/shows/draft-lineup";
import type { ShowDraft } from "@/lib/shows/edit-edits";
import { Choices } from "@/components/admin/ui/choice-select";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Card } from "@/components/admin/ui/record-shell";
import { markClass, MarkWord, proposedClass, ProposedWord, useEditor } from "./editor-context";
import { Cite } from "./cite";
import { RecordFooter } from "./record-footer";
import { DateFields, TimeFields } from "./show-time-fields";

const STATUS = SHOW_STATUS_OPTIONS.map((option) => [option.value, option.label] as const);

/** The show's own fields in the draft, and a patch of them. */
function useShowFields() {
  const { doc, update } = useEditor();
  const set = (patch: Partial<ShowDraft>) => update((d) => ({ ...d, show: { ...d.show, fields: { ...d.show.fields, ...patch } } }));
  return { draft: doc.show.fields, set };
}

/** The show's own fields of one card, with the show's change and proposal marks: they change the one show record. */
function ShowRecordFields({ children }: { children: ReactNode }) {
  const { marks, proposed } = useEditor();
  const mark = marks.get("show");
  const offer = proposed.marks.get("show");
  return (
    <div className={`${markClass(mark)} ${proposedClass(offer, mark)} flex min-w-0 flex-col gap-3`}>
      {mark || offer ? (
        <span className="flex flex-wrap gap-2">
          <MarkWord kind={mark} />
          <ProposedWord kind={offer} />
        </span>
      ) : null}
      {children}
    </div>
  );
}

/**
 * "When and where" (HSA-533), the first card of "About this show": the date and time, the place
 * and its name, whether the show took place, the event and the show type, each with its how sure
 * and cite mark. Every field writes into the draft.
 */
export function WhenAndWhereCard() {
  const { update, showTypes, doc } = useEditor();
  const { placeNames: names, placeLabel } = doc.show;
  const { draft, set } = useShowFields();
  return (
    <Card id="show-fields" title="When and where">
      <ShowRecordFields>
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
          // A new place starts with its main name (item 194).
          const list = choice.names ?? [];
          const main = mainPlaceName(list, choice.mainNameId);
          update((d) => ({
            ...d,
            show: { ...d.show, placeNames: list, placeLabel: choice.label, fields: { ...d.show.fields, placeId: choice.id, placeNameId: main?.id ?? null } },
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
      <EventFields draft={draft} set={set} />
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
      </ShowRecordFields>
    </Card>
  );
}

/** The bill's own fields of the show, at the top of the "Bill" card: billed as and the show's band. */
export function BillingFields() {
  const { doc, update } = useEditor();
  const { draft, set } = useShowFields();
  const { bandLabel } = doc.show;
  return (
    <ShowRecordFields>
      <Line label="Billed as" htmlFor="show-billed-as" wideHint hint={<LineHint id="show-billed-hint">What a flyer printed, if it differs</LineHint>}>
        <input id="show-billed-as" value={draft.billedAs} aria-describedby="show-billed-hint" onChange={(e) => set({ billedAs: e.target.value })} className={`${COMPACT_INPUT_CLASS} w-0 min-w-24 flex-1`} />
        <Cite recordKey="show" name="the show" aspect="SHOW_BILLING" context="billed as" />
      </Line>
      <RecordPicker
        kind="band"
        label="Band"
        value={draft.bandId === null ? null : { id: draft.bandId, label: bandLabel ?? "" }}
        emptyText="No band"
        onChange={(choice) => update((d) => ({ ...d, show: { ...d.show, bandLabel: choice?.label ?? null, fields: { ...d.show.fields, bandId: choice?.id ?? null } } }))}
        // A band the save makes, with the typed name (HSA-335).
        onNew={(text) => update((d) => ({ ...d, show: { ...d.show, bandLabel: typedName(text), fields: { ...d.show.fields, bandId: NEW_RECORD_ID } } }))}
      />
    </ShowRecordFields>
  );
}

/** "Did Hunter perform?", at the top of the "Lineup" card: it writes Hunter's absent entry and the show's how sure. */
export function HunterPerformed() {
  const { draft, set } = useShowFields();
  return (
    <ShowRecordFields>
      <HunterFields draft={draft} set={set} />
    </ShowRecordFields>
  );
}

/** The show's page text (HSA-351), in the "Page text and notes" card. Its strip sets who sees the show. */
export function ShowPageText() {
  const { draft, set } = useShowFields();
  return <RecordFooter name="the show" value={draft} onChange={set} publicBox={false} />;
}

/** Who sees the show (HSA-555): the "Public ▾" menu of the page text card's strip, as on a band, person, place or source. */
export function ShowPublicChoice() {
  const { draft, set } = useShowFields();
  const { pending } = useEditor();
  return <PublicChoice noun="show" value={draft.publicMark} disabled={pending} onChange={(publicMark) => set({ publicMark })} />;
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
