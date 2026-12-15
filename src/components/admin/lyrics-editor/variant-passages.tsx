"use client";

import { useId } from "react";
import { Segmented } from "@/components/admin/ui/compact";
import { ListButton } from "@/components/admin/record-editor/controls";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { PASSAGE_CHANGE_OPTIONS } from "@/lib/data/wording/passages";
import { versionName, type PassageChange, type VariantDraft, type VariantPassageDraft } from "@/lib/lyrics/draft";
import { linesOf, passageName, patchPassage } from "@/lib/lyrics/draft-places";
import { addNewPassageTo, addVariantPassage, patchVariantPassage, removeVariantPassage, variantName } from "@/lib/lyrics/draft-variants";
import { itemNames } from "@/lib/data/labels/item-label";
import { PassagePick } from "./lyric-controls";
import type { VersionProps } from "./version-cite";

/** `name`: what the line is called, by its passage ("verse 2"), or "the new passage" (HSA-538). */
type LineProps = Pick<VersionProps, "draft" | "marks" | "locked"> & { variant: VariantDraft; line: VariantPassageDraft; name: string };

/**
 * The name of each line, by its stored passage ("verse 2"). A line with no passage, or a passage
 * made in this draft (its label is typed in the line), is "the new passage": its labels stay put.
 */
function lineNames(draft: LineProps["draft"], variant: VariantDraft): string[] {
  return itemNames(
    variant.passages,
    (line) => {
      const passage = draft.doc.passages.find((p) => p.key === line.passageKey && !p.removed);
      return passage && passage.id !== null ? passageName(passage, draft.relabels) : "";
    },
    "passage",
  );
}

/**
 * The passage of one line. "Changed" and "Left out" pick a passage the variant's version sings;
 * "Added" may pick any passage of the work, or make a new one.
 */
function LinePassage({ draft, variant, line, name }: LineProps) {
  const version = draft.doc.versions.find((v) => v.key === variant.versionKey);
  const sung = new Set((version?.places ?? []).map((place) => place.passageKey));
  const choices = draft.doc.passages
    .filter((p) => !p.removed && (line.change === "ADDED" || sung.has(p.key) || p.key === line.passageKey))
    .map((p) => ({ key: p.key, label: passageName(p, draft.relabels), detail: sung.has(p.key) ? undefined : `not in ${version ? versionName(version) : "the version"}` }));
  const picked = draft.doc.passages.find((p) => p.key === line.passageKey);
  return (
    <>
      {/* Only an added line can make a new passage: a changed or dropped line names one the version sings. */}
      <PassagePick
        label={`Passage of ${name} in ${variantName(variant)}`}
        value={line.passageKey}
        choices={choices}
        onPick={(passageKey) => draft.update((d) => patchVariantPassage(d, variant.key, line.key, { passageKey }))}
        onNew={
          line.change === "ADDED"
            ? (typed) =>
                draft.update((d) => {
                  const made = addNewPassageTo(d, variant.key, line.key);
                  const key = made.variants.find((v) => v.key === variant.key)?.passages.find((l) => l.key === line.key)?.passageKey;
                  return typed === "" || !key ? made : patchPassage(made, key, { label: typed });
                })
            : undefined
        }
      />
      {/* HSA-374: a new passage needs a label before the save; code proposes one. */}
      {picked && picked.id === null ? <NewPassageLabel draft={draft} passageKey={picked.key} label={picked.label} name={name} variant={variant} /> : null}
    </>
  );
}

/** The label of a new passage made on a line, filled in with the label code proposes. */
function NewPassageLabel({ draft, passageKey, label, name, variant }: Pick<LineProps, "draft" | "name" | "variant"> & { passageKey: string; label: string }) {
  const id = useId();
  return (
    <span className="flex flex-col">
      <label htmlFor={id} className="sr-only">
        Label of {name} in {variantName(variant)}
      </label>
      <input id={id} value={label} placeholder="label, for example verse 4" className={COMPACT_INPUT_CLASS} onChange={(e) => draft.update((d) => patchPassage(d, passageKey, { label: e.target.value }))} />
    </span>
  );
}

/** One passage the variant changes: the passage, how (changed, added, left out), its words, and the ⋯ with Delete. */
function PassageLine(props: LineProps & { index: number; count: number }) {
  const { draft, variant, line, name, index, count, marks, locked } = props;
  const wordsId = useId();
  return (
    <ListRow rowKey={line.key} name={`${name} in ${variantName(variant)}`} index={index} count={count} disabled={locked} change={marks.get(line.key)} onDelete={() => draft.update((d) => removeVariantPassage(d, variant.key, line.key))}>
      <LinePassage {...props} />
      <Segmented label="How" options={PASSAGE_CHANGE_OPTIONS} value={line.change} onChange={(v) => draft.update((d) => patchVariantPassage(d, variant.key, line.key, { change: v as PassageChange }))} />
      <span className="flex min-w-48 flex-1 flex-col">
        {line.change === "LEFT_OUT" ? (
          <span className={HINT_CLASS}>none: left out</span>
        ) : (
          <>
            <label htmlFor={wordsId} className="sr-only">
              Words of {name} in {variantName(variant)} (private)
            </label>
            <textarea
              id={wordsId}
              rows={Math.max(2, linesOf(line.wording).length)}
              value={line.wording}
              placeholder="its words, private"
              className={COMPACT_TEXTAREA_CLASS}
              onChange={(e) => draft.update((d) => patchVariantPassage(d, variant.key, line.key, { wording: e.target.value }))}
            />
          </>
        )}
      </span>
    </ListRow>
  );
}

/** "Passages it changes": each a passage, marked changed, added or left out, with its words. The words are private. */
export function VariantPassages(props: Pick<VersionProps, "draft" | "marks" | "locked"> & { variant: VariantDraft }) {
  const { draft, variant, locked } = props;
  const names = lineNames(draft, variant);
  return (
    <div className="flex flex-col gap-1">
      {variant.passages.length === 0 ? <p className={HINT_CLASS}>No passage yet.</p> : null}
      <RowList label={`Passages ${variantName(variant)} changes`}>
        {variant.passages.map((line, i) => (
          <PassageLine key={line.key} {...props} line={line} name={names[i]} index={i} count={variant.passages.length} />
        ))}
      </RowList>
      <ListButton
        label="Add a passage it changes"
        disabled={locked}
        hint={`"Added" may pick a passage the version does not sing, or make a new one. The words are private.`}
        onClick={() => draft.update((d) => addVariantPassage(d, variant.key).doc)}
      />
    </div>
  );
}
