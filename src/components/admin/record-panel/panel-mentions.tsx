"use client";

import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { RecordPicker } from "@/components/admin/record-picker";
import { CERTAINTIES, SelectField } from "@/components/admin/record-editor/controls";
import { BUTTON_CLASS, HINT_CLASS, ROW_CLASS } from "@/components/admin/ui/styles";
import type { PickerKind } from "@/lib/data/picker";
import { addMention, patchMention, removeMention, type PanelMention } from "@/lib/records/record-panel";
import type { RecordPanelProps } from "./record-panel";

const BUTTON = BUTTON_CLASS.secondary;

const TARGET_KINDS: Array<[PickerKind, string]> = [
  ["person", "A person"],
  ["place", "A place"],
  ["work", "A work"],
  ["band", "A band"],
];


/** The record a mention names: pick its kind, then search for it. A stored target of another kind shows as text. */
function MentionTarget({ mention, title, set }: { mention: PanelMention; title: string; set: (patch: Parameters<typeof patchMention>[2]) => void }) {
  const kinds: Array<[string, string]> = mention.targetKind === null || mention.otherTarget ? [["", "Another kind of record"], ...TARGET_KINDS] : TARGET_KINDS;
  return (
    <>
      <SelectField label={`What ${title} names`} value={mention.targetKind ?? ""} options={kinds} onChange={(v) => (v === "" ? set({ targetKind: null, target: mention.otherTarget ?? null, otherTarget: null }) : set({ targetKind: v as PickerKind, target: null, otherTarget: mention.otherTarget ?? (mention.targetKind === null ? mention.target : null) }))} />
      {mention.targetKind === null ? (
        <p>
          <span className="font-semibold">Record:</span> {mention.target?.label}
        </p>
      ) : (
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

function MentionCard({ mention, index, props }: { mention: PanelMention; index: number; props: RecordPanelProps }) {
  const { name, update, marks, pending, referenceKinds } = props;
  const mark = marks.get(mention.key);
  const title = `mention ${index + 1} on ${name}`;
  const set = (patch: Parameters<typeof patchMention>[2]) => update((p) => patchMention(p, mention.key, patch));
  if (mention.removed) {
    return (
      <li className={`${ROW_CLASS} ${markClass(mark)} flex flex-wrap items-center gap-2`}>
        <MarkWord kind={mark} />
        <span>{mention.target?.label}</span>
        <button type="button" disabled={pending} className={BUTTON} onClick={() => update((p) => removeMention(p, mention.key, false))}>
          Keep {title}
        </button>
      </li>
    );
  }
  return (
    <li className={`${ROW_CLASS} ${markClass(mark)} flex flex-col gap-2`}>
      <MarkWord kind={mark} />
      <SelectField label={`Kind of ${title}`} value={String(mention.referenceKindId)} options={referenceKinds.map((k) => [String(k.id), k.label])} onChange={(v) => set({ referenceKindId: Number(v) })} />
      <MentionTarget mention={mention} title={title} set={set} />
      <RecordPicker kind="person" label={`Said by, ${title}`} value={mention.saidBy} emptyText="Not stated" onChange={(choice) => set({ saidBy: choice ? { id: choice.id, label: choice.label } : null })} />
      <SelectField label={`How sure is ${title}`} value={mention.certainty} options={CERTAINTIES} onChange={(certainty) => set({ certainty })} />
      <button type="button" disabled={pending} className={`${BUTTON} self-start`} onClick={() => update((p) => removeMention(p, mention.key))}>
        Remove {title}
      </button>
    </li>
  );
}

/** What the record mentions: a kind, the record it names, who said it and how sure. */
export function PanelMentions(props: RecordPanelProps & { panel: NonNullable<RecordPanelProps["panel"]> }) {
  const { panel, name, update, pending, referenceKinds } = props;
  const first = referenceKinds[0];
  return (
    <div className="flex flex-col gap-2">
      <h4 className="font-semibold">Mentions</h4>
      <p className={HINT_CLASS}>A line from another song or poem inside a song is a &ldquo;quotes&rdquo; mention, not a row.</p>
      {panel.mentions.length === 0 ? <p>No mentions on {name}.</p> : null}
      <ul className="flex flex-col gap-2">
        {panel.mentions.map((mention, index) => (
          <MentionCard key={mention.key} mention={mention} index={index} props={props} />
        ))}
      </ul>
      <button type="button" disabled={pending || !first} className={`${BUTTON} self-start`} onClick={() => update((p, newKey) => addMention(p, newKey("ref"), first.id))}>
        Add a mention to {name}
      </button>
    </div>
  );
}
