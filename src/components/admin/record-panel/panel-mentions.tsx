"use client";

import { useId } from "react";
import { panelRowProps } from "./panel-row";
import { RecordPicker } from "@/components/admin/record-picker";
import { ListButton, SelectField, TextField } from "@/components/admin/record-editor/controls";
import { HowSure } from "@/components/admin/ui/fact-line";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { CERTAINTY } from "@/lib/certainty";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS } from "@/components/admin/ui/styles";
import type { PickerKind } from "@/lib/data/picker";
import { dateBoxPreview } from "@/lib/partial-date";
import { RecordFooter } from "./record-footer";
import { addMention, panelMentionNames, patchMention, removeMention, setTargetKind, type PanelMention } from "@/lib/records/record-panel";
import type { RecordPanelProps } from "./record-panel";

const BUTTON = BUTTON_CLASS.secondary;

const TARGET_KINDS: Array<[PickerKind, string]> = [
  ["person", "A person"],
  ["place", "A place"],
  ["work", "A work"],
  ["band", "A band"],
];


/** The record a mention names: pick its kind, then search for it. A stored target of another kind shows as text. */
function MentionTarget({ mention, title, set, update }: { mention: PanelMention; title: string; set: (patch: Parameters<typeof patchMention>[2]) => void; update: RecordPanelProps["update"] }) {
  const kinds: Array<[string, string]> = mention.targetKind === null || mention.otherTarget ? [["", "Another kind of record"], ...TARGET_KINDS] : TARGET_KINDS;
  return (
    <>
      <SelectField label={`What ${title} names`} value={mention.targetKind ?? ""} options={kinds} onChange={(v) => update((p) => setTargetKind(p, mention.key, v === "" ? null : (v as PickerKind)))} />
      {mention.targetKind === null ? (
        <p>
          <span className="font-semibold">Record:</span> {mention.target?.label}
        </p>
      ) : (
        // No "+ New": no draft makes the record a mention names yet.
        <RecordPicker
          kind={mention.targetKind}
          label={`Record of ${title}`}
          value={mention.target}
          emptyText="Not picked yet"
          clearable={false}
          onChange={(choice) => set({ target: choice ? { id: choice.id, label: choice.label } : null })}
        />
      )}
    </>
  );
}

/** The "date not certain" tick offers these; a stored "not known" stays offered while it is the value. */
const DOUBTS = (value: string) => CERTAINTY.filter(([v]) => v === "PROBABLE" || v === "POSSIBLE" || (v === "UNKNOWN" && value === "UNKNOWN"));

/** The mention's date (HSA-358): one box like the show's date, with its preview, "as written" and "date not certain". */
function MentionDate({ mention, title, set }: { mention: PanelMention; title: string; set: (patch: Parameters<typeof patchMention>[2]) => void }) {
  const id = useId();
  const preview = mention.date.trim() === "" && mention.dateAsWritten.trim() === "" ? null : dateBoxPreview(mention);
  const uncertain = mention.dateCertainty !== "CONFIRMED";
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="sr-only">Date of {title}</legend>
      <div className={FIELD_CLASS}>
        <label htmlFor={`${id}-date`}>Date of {title}</label>
        <input id={`${id}-date`} value={mention.date} onChange={(e) => set(e.target.value.trim() === "" ? { date: e.target.value, dateCertainty: "CONFIRMED" } : { date: e.target.value })} aria-describedby={`${id}-hint ${id}-preview`} className={INPUT_CLASS} />
        <span id={`${id}-hint`} className="text-small font-normal text-muted">
          1980-02-04, 1980-02, 1980, or 1980-02-04 to 1980-02-06; empty when there is none
        </span>
        <span id={`${id}-preview`} role="status" className={`text-small font-normal ${preview && "error" in preview ? "text-danger" : "text-body"}`}>
          {preview === null ? "" : "error" in preview ? preview.error : `On the page: ${preview.text}`}
        </span>
      </div>
      <TextField label={`How the source words the date, ${title}`} value={mention.dateAsWritten} onChange={(dateAsWritten) => set({ dateAsWritten })} />
      <div className="flex flex-wrap items-end gap-3">
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={uncertain} onChange={(e) => set({ dateCertainty: e.target.checked ? "PROBABLE" : "CONFIRMED" })} />
          Date not certain, {title}
        </label>
        {uncertain ? <HowSure fact={`the date of ${title}`} value={mention.dateCertainty} options={DOUBTS(mention.dateCertainty)} onChange={(dateCertainty) => set({ dateCertainty })} /> : null}
      </div>
    </fieldset>
  );
}

/**
 * One mention, in the one row pattern (HSA-511): its fields, and Delete in the ⋯ menu. Mentions
 * have no order. A removed mention has no menu, only Keep.
 */
function MentionCard({ mention, mentionName, index, count, props }: { mention: PanelMention; mentionName: string; index: number; count: number; props: RecordPanelProps }) {
  const { name, update, marks, pending, referenceKinds, mentionCite, makePerson } = props;
  const mark = marks.get(mention.key);
  const title = `${mentionName} on ${name}`;
  const set = (patch: Parameters<typeof patchMention>[2]) => update((p) => patchMention(p, mention.key, patch));
  return (
    <ListRow name={title} index={index} count={count} {...panelRowProps(mention, mark, pending, () => update((p) => removeMention(p, mention.key)))}>
      {mention.removed ? (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span>{mention.target?.label}</span>
          <button type="button" disabled={pending} className={BUTTON} onClick={() => update((p) => removeMention(p, mention.key, false))}>
            Keep {title}
          </button>
        </div>
      ) : (
        <div className="flex min-w-0 flex-1 basis-full flex-col gap-2">
          <SelectField label={`Kind of ${title}`} value={String(mention.referenceKindId)} options={referenceKinds.map((k) => [String(k.id), k.label])} onChange={(v) => set({ referenceKindId: Number(v) })} />
          <MentionTarget mention={mention} title={title} set={set} update={update} />
          {/* "+ New person" only where the editor gives `makePerson`: the other record drafts make new people for citations only. */}
          <RecordPicker
            kind="person"
            label={`Said by, ${title}`}
            value={mention.saidBy}
            emptyText="Not stated"
            onChange={(choice) => set({ saidBy: choice ? { id: choice.id, label: choice.label } : null })}
            onNew={makePerson ? (typed) => set({ saidBy: makePerson(typed) }) : undefined}
          />
          <div>
            <HowSure fact={title} value={mention.certainty} onChange={(certainty) => set({ certainty })} />
          </div>
          <MentionDate mention={mention} title={title} set={set} />
          <TextField label={`Note of ${title}`} hint="Which line, and why. Short." value={mention.note} onChange={(note) => set({ note })} />
          {/* A stored mention cites its own record (HSA-358); a new one cites once it is saved. */}
          {mentionCite && mention.id !== null ? <div>{mentionCite(mention, title)}</div> : null}
          <RecordFooter name={title} value={mention} pending={pending} onChange={set} />
        </div>
      )}
    </ListRow>
  );
}

/** What the record mentions: a kind, the record it names, who said it and how sure. */
export function PanelMentions(props: RecordPanelProps & { panel: NonNullable<RecordPanelProps["panel"]> }) {
  const { panel, name, update, pending, referenceKinds } = props;
  const first = referenceKinds[0];
  const names = panelMentionNames(panel.mentions);
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Mentions</h4>
      <p className={HINT_CLASS}>A line from another song or poem inside a song is a &ldquo;quotes&rdquo; mention, not a row.</p>
      {panel.mentions.length === 0 ? <p>No mentions on {name}.</p> : null}
      <RowList label={`Mentions on ${name}`}>
        {panel.mentions.map((mention, index) => (
          <MentionCard key={mention.key} mention={mention} mentionName={names.get(mention.key) ?? "the mention"} index={index} count={panel.mentions.length} props={props} />
        ))}
      </RowList>
      <ListButton label={`Add a mention to ${name}`} disabled={pending || !first} onClick={() => update((p, newKey) => addMention(p, newKey("ref"), first.id))} />
    </div>
  );
}
