"use client";

import { useId, useState, type ReactNode } from "react";
import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { LyricRecordPanel } from "./lyric-record-panel";
import { TextLink } from "@/components/admin/ui/components";
import { IconDelete } from "@/components/admin/ui/icon-delete";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { ChangeKind } from "@/lib/changes/draft-change";
import { PASSAGE_ROLE_OPTIONS } from "@/lib/data/wording/passages";
import { versionName, type LyricsEditData, type PassageDraft, type PassageRole } from "@/lib/lyrics/draft";
import { addPassage, passageDeleteRefusal, passageName, patchPassage, placesOfPassage, removePassage, restorePassage, rowsOfPassage } from "@/lib/lyrics/draft-places";
import { TextLine } from "./version-facts";
import { HEADING } from "./version-list";
import type { LyricsDraft } from "./use-lyrics-draft";

interface Props {
  data: LyricsEditData;
  draft: LyricsDraft;
  marks: ReadonlyMap<string, ChangeKind>;
  locked: boolean;
  /** Open a version in the centre: a place in "Where it is used" opens its version. */
  onOpenVersion: (key: string) => void;
}

/** How a row uses a passage, as "Where it is used" names it. */
const THROUGH: ReadonlyArray<readonly [string, string]> = [
  ["PortionEntry", "Passages covered"],
  ["Rendition", "Renditions"],
  ["VocalEntry", "Sung by"],
  ["Appearance", "Heard as a motif"],
];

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
      {THROUGH.map(([type, label]) => {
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
      <UseLine label="Credits">{stored && stored.uses.credits > 0 ? <TextLink href={`/admin/works/${data.workId}`}>{`${stored.uses.credits} ${stored.uses.credits === 1 ? "credit" : "credits"}, in the work editor`}</TextLink> : none}</UseLine>
    </section>
  );
}

/** The opened passage: label with the proposed one beside it, role, description, where it is used, delete, then its record panel. */
function PassagePanel(props: Props & { passage: PassageDraft }) {
  const { data, draft, marks, locked, passage } = props;
  const reasonId = useId();
  const set = (patch: Partial<PassageDraft>) => draft.update((d) => patchPassage(d, passage.key, patch));
  const proposed = draft.relabels.find((r) => r.key === passage.key);
  const name = `passage "${passageName(passage, draft.relabels)}"`;
  if (passage.removed) {
    return (
      <section aria-label={`Deleted: ${passage.label}`} className="flex flex-col gap-2 rounded-card border-2 border-danger p-2">
        <p>The passage {passage.label} goes when you save the draft.</p>
        <button type="button" disabled={locked} className={`${BUTTON_CLASS.secondary} self-start`} onClick={() => draft.update((d) => restorePassage(d, passage.key))}>
          Undo the delete of {passage.label}
        </button>
      </section>
    );
  }
  const refusal = passageDeleteRefusal(draft.doc, passage, data.passages);
  const rows = rowsOfPassage(passage.id === null ? undefined : data.passages.find((p) => p.id === passage.id));
  return (
    <section aria-label={`Passage ${passageName(passage, draft.relabels)}`} className="flex flex-col gap-2 rounded-card border-2 border-gold-darker p-2 [--line-label:5.5rem]">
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
      <span className="flex items-center gap-2">
        <IconDelete words={`Delete passage ${passageName(passage, draft.relabels)}`} disabled={refusal !== null || locked} reasonId={refusal ? reasonId : undefined} onClick={() => draft.update((d) => removePassage(d, passage.key))} />
        <span aria-hidden="true" className="text-small">
          Delete passage
        </span>
      </span>
      {refusal ? (
        <div id={reasonId} className={`${HINT_CLASS} flex flex-col`}>
          <span>{refusal}</span>
          {rows.map((row) => (
            <TextLink key={row.segmentId} href={row.href}>
              {row.line}
            </TextLink>
          ))}
          {rows.length > 0 ? <span>Take it off those rows first.</span> : null}
        </div>
      ) : null}
      {passage.id !== null && draft.doc.panels[passage.key] ? (
        <>
          <LyricRecordPanel data={data} draft={draft} recordKey={passage.key} name={name} changesHeading="Changes to this passage" marks={marks} locked={locked} />
          <RecordFooter name={name} value={passage} pending={locked} onChange={(patch) => set(patch)} />
        </>
      ) : (
        <p className={HINT_CLASS}>A new passage has notes and mentions once it is saved.</p>
      )}
    </section>
  );
}

/**
 * The work's passages in the left column of the lyric page (HSA-370). Each opens in place: its
 * label (code proposes it after a change of role or order), role, description, where it is used,
 * delete, and its record panel. Delete waits while a row uses the passage, with the rows listed.
 */
export function PassageList(props: Props) {
  const { draft, marks, locked } = props;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const passages = draft.doc.passages;
  const where = (key: string) =>
    placesOfPassage(draft.doc, key)
      .filter((p) => p.version.key === draft.doc.displayKey)
      .map((p) => p.number)
      .join(", ");
  return (
    <section aria-labelledby="passages" className="flex flex-col gap-1">
      <h2 id="passages" className={HEADING}>
        Passages {passages.filter((p) => !p.removed).length}
      </h2>
      {passages.length === 0 ? <p className={HINT_CLASS}>None yet.</p> : null}
      <ul className="flex flex-col gap-1">
        {passages.map((passage) => {
          const open = passage.key === openKey;
          const at = where(passage.key);
          return (
            <li key={passage.key} className={`flex flex-col gap-1 ${markClass(marks.get(passage.key))}`}>
              <span className="flex flex-wrap items-center gap-2 text-small">
                <button type="button" aria-expanded={open} className={`${TEXT_BUTTON_CLASS} text-left`} onClick={() => setOpenKey(open ? null : passage.key)}>
                  {passageName(passage, draft.relabels)}
                </button>
                {at ? <span className={HINT_CLASS}>· at {at}</span> : null}
                <MarkWord kind={marks.get(passage.key)} />
              </span>
              {open ? <PassagePanel {...props} passage={passage} /> : null}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={locked}
        className={`${TEXT_BUTTON_CLASS} self-start`}
        onClick={() => {
          const { key } = addPassage(draft.doc);
          draft.update((d) => addPassage(d).doc);
          setOpenKey(key);
        }}
      >
        + Add a passage
      </button>
    </section>
  );
}
