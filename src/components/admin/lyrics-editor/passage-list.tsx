"use client";

import type { ReactNode } from "react";
import { ListButton } from "@/components/admin/record-editor/controls";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { TextLink } from "@/components/admin/ui/components";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { LyricRecordPanel } from "./lyric-record-panel";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { ChangeKind } from "@/lib/changes/draft-change";
import { creditCountWords, PASSAGE_ROLE_OPTIONS, PASSAGE_USE_LABELS } from "@/lib/data/wording/passages";
import { versionName, type LyricsEditData, type PassageDraft, type PassageRole } from "@/lib/lyrics/draft";
import { itemNamesByKey } from "@/lib/data/labels/item-label";
import { addPassage, labelOf, passageDeleteRefusal, passageName, patchPassage, placesOfPassage, removePassage, restorePassage, rowsOfPassage } from "@/lib/lyrics/draft-places";
import { SONG_PASSAGES_TITLE } from "@/lib/data/wording/lyric-page";
import { countNote } from "@/lib/data/wording/record-groups";
import { ListGroup } from "./list-group";
import { TextLine } from "./version-facts";
import type { LyricsDraft } from "./use-lyrics-draft";

interface Props {
  data: LyricsEditData;
  draft: LyricsDraft;
  marks: ReadonlyMap<string, ChangeKind>;
  locked: boolean;
  /** Select a version: a place in "Where it is used" opens its version in the panel. */
  onOpenVersion: (key: string) => void;
}

function UseLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-2 text-small">
      <span className="font-semibold">{label}</span>
      <span className="flex min-w-0 flex-col">{children}</span>
    </div>
  );
}

const none = <span className={HINT_CLASS}>none</span>;

/** "Where it is used": the places of the draft, the variants, the rows by how they use it, and the credits. Each line is linked, or reads "none". */
function WhereUsed({ data, draft, passage, onOpenVersion }: Props & { passage: PassageDraft }) {
  const stored = passage.id === null ? undefined : data.passages.find((p) => p.id === passage.id);
  const places = placesOfPassage(draft.doc, passage.key);
  const versions = [...new Set(places.map((p) => p.version))];
  return (
    <section aria-label={`Where ${passageName(passage, draft.relabels)} is used`} className="flex flex-col gap-1">
      <h4 className="text-small font-semibold">Where it is used</h4>
      <UseLine label="Places">
        {versions.length === 0
          ? none
          : versions.map((version) => (
              <button key={version.key} type="button" className={`${TEXT_BUTTON_CLASS} self-start text-left`} onClick={() => onOpenVersion(version.key)}>
                {places
                  .filter((p) => p.version === version)
                  .map((p) => p.number)
                  .join(", ")}{" "}
                of {versionName(version)}
              </button>
            ))}
      </UseLine>
      <UseLine label="Variants">{stored && stored.uses.variants.length > 0 ? stored.uses.variants.map((v) => <span key={v.id}>{`${v.name} (of ${v.version})`}</span>) : none}</UseLine>
      {PASSAGE_USE_LABELS.map(([type, label]) => {
        const rows = (stored?.uses.rows ?? []).filter((row) => row.through === type);
        return (
          <UseLine key={type} label={label}>
            {rows.length === 0
              ? none
              : rows.map((row) => (
                  <TextLink key={`${type}-${row.segmentId}`} href={row.href}>
                    {row.line}
                  </TextLink>
                ))}
          </UseLine>
        );
      })}
      <UseLine label="Credits">{stored && stored.uses.credits > 0 ? <TextLink href={`/admin/works/${data.workId}`}>{`${creditCountWords(stored.uses.credits)}, in the work editor`}</TextLink> : none}</UseLine>
    </section>
  );
}

/** The opened passage: label with the proposed one beside it, role, description, where it is used, and why it cannot be deleted. */
function PassageFields(props: Props & { passage: PassageDraft; refusal: string | null }) {
  const { data, draft, passage, refusal } = props;
  const set = (patch: Partial<PassageDraft>) => draft.update((d) => patchPassage(d, passage.key, patch));
  const proposed = draft.relabels.find((r) => r.key === passage.key);
  const rows = rowsOfPassage(passage.id === null ? undefined : data.passages.find((p) => p.id === passage.id));
  return (
    <section aria-label={`Passage ${passageName(passage, draft.relabels)}`} className="flex flex-col gap-2">
      <TextLine
        label="Label"
        value={passage.label}
        onChange={(label) => set({ label })}
        hint={<span className={HINT_CLASS}>{proposed ? `Proposed: ${proposed.to}. The save uses it.` : "From its role and its place in the order of the version shown by default."}</span>}
      />
      <fieldset className="flex flex-col gap-1">
        <legend className="text-small font-semibold">Role</legend>
        <span className="flex flex-wrap gap-x-3">
          {PASSAGE_ROLE_OPTIONS.map(([value, words]) => (
            <label key={value} className={COMPACT_CHOICE_CLASS}>
              <input type="radio" name={`role-${passage.key}`} className={COMPACT_CHOICE_INPUT_CLASS} checked={passage.role === value} onChange={() => set({ role: value as PassageRole })} />
              {words}
            </label>
          ))}
        </span>
      </fieldset>
      <TextLine label="Description" value={passage.description} placeholder="optional" onChange={(description) => set({ description })} />
      <WhereUsed {...props} />
      {refusal && rows.length > 0 ? (
        <div className={`${HINT_CLASS} flex flex-col`}>
          <span>Rows that use it:</span>
          {rows.map((row) => (
            <TextLink key={row.segmentId} href={row.href}>
              {row.line}
            </TextLink>
          ))}
          <span>Take it off those rows first.</span>
        </div>
      ) : null}
      {passage.id !== null && draft.doc.panels[passage.key] ? null : <p className={HINT_CLASS}>A new passage has notes and mentions once it is saved.</p>}
    </section>
  );
}

/** One passage: its name and where the version shown by default sings it; its fields open in place, and its ⋯ holds its notes and Delete. */
function PassageRow(props: Props & { passage: PassageDraft; index: number; count: number; at: string; name: string }) {
  const { data, draft, marks, locked, passage, index, count, at, name } = props;
  const label = passageName(passage, draft.relabels);
  const mark = marks.get(passage.key);
  if (passage.removed) {
    // A deleted stored passage stays listed until the save, with Undo.
    return (
      <ListRow rowKey={passage.key} name={name} index={index} count={count} change={mark}>
        <span className="text-small line-through">{passage.label}</span>
        <button type="button" disabled={locked} className={`${TEXT_BUTTON_CLASS} text-small`} onClick={() => draft.update((d) => restorePassage(d, passage.key))}>
          Undo the delete of {passage.label}
        </button>
      </ListRow>
    );
  }
  const refusal = passageDeleteRefusal(draft.doc, passage, data.passages);
  const stored = passage.id !== null && draft.doc.panels[passage.key];
  const set = (patch: Partial<PassageDraft>) => draft.update((d) => patchPassage(d, passage.key, patch));
  return (
    <ListRow
      rowKey={passage.key}
      name={name}
      index={index}
      count={count}
      change={mark}
      disabled={locked}
      details={<PassageFields {...props} refusal={refusal} />}
      onDelete={() => draft.update((d) => removePassage(d, passage.key))}
      blocked={refusal}
      panel={
        stored ? (
          <>
            <LyricRecordPanel data={data} draft={draft} recordKey={passage.key} name={name} changesHeading="Changes to this passage" marks={marks} locked={locked} />
            <RecordFooter name={name} value={passage} pending={locked} onChange={(patch) => set(patch)} />
          </>
        ) : null
      }
    >
      <span className="flex flex-wrap items-center gap-2 text-small">
        <span className="font-semibold">{label}</span>
        {at ? <span className={HINT_CLASS}>· at {at}</span> : null}
      </span>
    </ListRow>
  );
}

/**
 * The song's passages, the last group of the lyric page's list card (HSA-370, HSA-540), on the one row pattern
 * (HSA-512). Each opens in place: its label (code proposes it after a change of role or order),
 * role, description and where it is used. Its ⋯ holds its notes, mentions and changes, and Delete.
 * Delete waits while a row uses the passage, with the rows listed in its details.
 */
export function PassageList(props: Props) {
  const { draft, locked } = props;
  const passages = draft.doc.passages;
  const where = (key: string) =>
    placesOfPassage(draft.doc, key)
      .filter((p) => p.version.key === draft.doc.displayKey)
      .map((p) => p.number)
      .join(", ");
  const kept = passages.filter((p) => !p.removed);
  // Each row by its label (HSA-538): two that read alike, such as two new passages, get "no. 1", "no. 2".
  const names = itemNamesByKey(passages, (p) => (labelOf(p, draft.relabels) === "" ? "" : `passage "${labelOf(p, draft.relabels)}"`), "passage");
  return (
    <ListGroup id="passages" title={SONG_PASSAGES_TITLE} note={countNote(kept.length, "passage")}>
      {passages.length === 0 ? <p className={HINT_CLASS}>None yet.</p> : null}
      <RowList label={SONG_PASSAGES_TITLE}>
        {passages.map((passage, index) => (
          <PassageRow key={passage.key} {...props} passage={passage} index={index} count={passages.length} at={where(passage.key)} name={names.get(passage.key)!} />
        ))}
      </RowList>
      <ListButton label="Add a passage" disabled={locked} onClick={() => draft.update((d) => addPassage(d).doc)} />
    </ListGroup>
  );
}
