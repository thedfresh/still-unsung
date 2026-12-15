"use client";

import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { ListButton } from "@/components/admin/record-editor/controls";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS, SELECTED_ROW_CLASS } from "@/components/admin/ui/styles";
import type { ChangeKind } from "@/lib/changes/draft-change";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { versionGroupTitle } from "@/lib/data/wording/lyric-page";
import { countNote } from "@/lib/data/wording/record-groups";
import { itemNamesByKey } from "@/lib/data/labels/item-label";
import { CancelClose } from "@/components/admin/ui/cancel-close";
import { addVersion, removeVersion, setDisplay, type LyricsEditData, type VersionDraft, type VersionOf } from "@/lib/lyrics/draft";
import { ListGroup } from "./list-group";
import { PassageList } from "./passage-list";
import type { LyricsDraft } from "./use-lyrics-draft";
import { VersionPlaces } from "./version-places";

interface Props {
  data: LyricsEditData;
  draft: LyricsDraft;
  recent: RecentEvidence[];
  marks: ReadonlyMap<string, ChangeKind>;
  locked: boolean;
  /** The version open in the panel; null when none. */
  openKey: string | null;
  onOpen: (key: string) => void;
  /** A version being made from variants (HSA-376), listed as "<name> (new)" and open in the panel; null when none. */
  promoted?: string | null;
  /** True while a promotion is open: the versions and the passages wait, so nothing moves under it. */
  waiting?: boolean;
}

/**
 * One version as a row of the list card: its name selects it, and the panel shows it. A words
 * version has "Shown by default". The selected words version lists its passages under it, in the
 * sung order, with ↑ ↓ and a drag handle.
 */
function VersionRow({ version, name, open, mark, withDefault, ...props }: Props & { version: VersionDraft; name: string; open: boolean; mark: ChangeKind | undefined; withDefault: boolean }) {
  const { draft, onOpen } = props;
  return (
    <li data-version={version.key} className="flex min-w-0 flex-col">
      <div className={`flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-button px-2.5 ${open ? SELECTED_ROW_CLASS : "hover:bg-panel"} ${markClass(mark)}`}>
        <button type="button" aria-current={open || undefined} className="min-w-0 flex-1 break-words py-1 text-left text-ink hover:underline" onClick={() => onOpen(version.key)}>
          {name}
        </button>
        <MarkWord kind={mark} />
        {/* A version this draft added: Cancel and × take it back out, as Delete does (HSA-555). */}
        {version.id === null && !version.removed ? <CancelClose cancelName={`Cancel ${name}`} closeWords={`Close ${name} without saving`} disabled={props.locked} onCancel={() => draft.update((d) => removeVersion(d, version.key))} /> : null}
        {withDefault && !version.removed ? (
          <label className={COMPACT_CHOICE_CLASS}>
            <input type="radio" name="shown-by-default" className={COMPACT_CHOICE_INPUT_CLASS} checked={draft.doc.displayKey === version.key} onChange={() => draft.update((d) => setDisplay(d, version.key))} aria-label={`Show ${name} by default`} />
            Shown by default
          </label>
        ) : null}
      </div>
      {open && withDefault && !version.removed ? <VersionPlaces {...props} version={version} /> : null}
    </li>
  );
}

/** One group of versions: of the words or of the tune. */
function VersionGroup({ of, ...props }: Props & { of: VersionOf }) {
  const { draft, marks, openKey, onOpen, promoted = null } = props;
  const words = of === "WORDS";
  const versions = draft.doc.versions.filter((v) => v.versionOf === of);
  // Each row by its name (HSA-538): two that read alike, such as two new versions, get "no. 1", "no. 2".
  const names = itemNamesByKey(versions, (v) => v.name, "version");
  // The new version opens in the panel. Its key comes from the draft as shown, which the update starts from.
  const add = () => {
    const { key } = addVersion(draft.doc, of);
    draft.update((d) => addVersion(d, of).doc);
    onOpen(key);
  };
  return (
    <ListGroup id={`versions-${of.toLowerCase()}`} title={versionGroupTitle(of)} note={countNote(versions.filter((v) => !v.removed).length, "version")}>
      {versions.length === 0 ? <p className={HINT_CLASS}>None yet.</p> : null}
      <ul aria-label={versionGroupTitle(of)} className="flex min-w-0 flex-col gap-1">
        {versions.map((version) => (
          <VersionRow key={version.key} {...props} version={version} name={names.get(version.key)!} open={version.key === openKey} mark={marks.get(version.key)} withDefault={words} />
        ))}
        {words && promoted !== null ? (
          <li aria-current="true" className={`rounded-button px-2.5 py-2 ${SELECTED_ROW_CLASS}`}>
            {promoted}
          </li>
        ) : null}
      </ul>
      <ListButton label={`Add a version of the ${words ? "words" : "tune"}`} disabled={props.locked} onClick={add} />
    </ListGroup>
  );
}

/**
 * The lyric page's list (HSA-540), in the list card under "About this song": the versions of the
 * words and of the tune, each a row; under the selected words version, its passages in order; then
 * the song's passages. While a promotion is open, the list waits.
 */
export function VersionList(props: Props) {
  return (
    <fieldset disabled={props.waiting} className="m-0 flex min-w-0 flex-col border-0 p-0">
      <VersionGroup {...props} of="WORDS" />
      <VersionGroup {...props} of="TUNE" />
      <PassageList data={props.data} draft={props.draft} marks={props.marks} locked={props.locked} onOpenVersion={props.onOpen} />
    </fieldset>
  );
}
