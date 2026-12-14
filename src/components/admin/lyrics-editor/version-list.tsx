"use client";

import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { ListButton } from "@/components/admin/record-editor/controls";
import { TextLink } from "@/components/admin/ui/components";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
import { RecordGroup } from "@/components/admin/ui/record-group";
import { namesPart, summaryWords } from "@/lib/data/wording/record-groups";
import type { ChangeKind } from "@/lib/changes/draft-change";
import { addVersion, setDisplay, versionName, type LyricsDoc, type LyricsEditData, type VersionDraft, type VersionOf } from "@/lib/lyrics/draft";

interface Props {
  data: LyricsEditData;
  doc: LyricsDoc;
  update: (change: (doc: LyricsDoc) => LyricsDoc) => void;
  marks: ReadonlyMap<string, ChangeKind>;
  openKey: string | null;
  onOpen: (key: string) => void;
  /** A version being made from variants (HSA-376), listed as "<name> (new)" and open in the centre; null when none. */
  promoted?: string | null;
}

export const HEADING = SMALL_HEADING;

/** One list of versions: of the words or of the tune. Words versions carry the "Shown by default" radio. */
function VersionGroup({ doc, update, marks, openKey, onOpen, of, promoted = null }: Omit<Props, "data"> & { of: VersionOf }) {
  const words = of === "WORDS";
  const heading = words ? "Versions of the words" : "Versions of the tune";
  const id = `versions-${of.toLowerCase()}`;
  const versions = doc.versions.filter((v) => v.versionOf === of);
  // The new version opens in the centre. Its key comes from the draft as shown, which the update starts from.
  const add = () => {
    const { key } = addVersion(doc, of);
    update((d) => addVersion(d, of).doc);
    onOpen(key);
  };
  const shown = versions.filter((v) => !v.removed);
  const summary = summaryWords([namesPart("Versions", shown.map(versionName), 3), words && promoted !== null ? promoted : null]);
  // The list's versions by their place in the draft, with their panels; the words list also holds the default.
  const changes = [
    ...doc.versions.flatMap((v, index) => (v.versionOf === of ? [`versions.${index}`, `panels.${v.key}`] : [])),
    ...(words ? ["displayKey"] : []),
  ];
  return (
    <RecordGroup id={id} title={heading} summary={summary} changes={changes}>
      {versions.length === 0 ? <p className={HINT_CLASS}>None yet.</p> : null}
      <ul className="flex flex-col gap-1">
        {versions.map((version) => (
          <VersionItem key={version.key} version={version} doc={doc} update={update} mark={marks.get(version.key)} open={version.key === openKey} onOpen={onOpen} withDefault={words} />
        ))}
        {words && promoted !== null ? (
          <li aria-current="true" className="rounded-control border border-gold-darker bg-surface px-2 py-1 text-small font-semibold">
            {promoted}
          </li>
        ) : null}
      </ul>
      <ListButton label={`Add a version of the ${words ? "words" : "tune"}`} onClick={add} />
    </RecordGroup>
  );
}

function VersionItem({ version, doc, update, mark, open, onOpen, withDefault }: { version: VersionDraft; doc: LyricsDoc; update: Props["update"]; mark: ChangeKind | undefined; open: boolean; onOpen: (key: string) => void; withDefault: boolean }) {
  const name = versionName(version);
  return (
    <li className={`flex flex-col gap-1 rounded-control border px-2 py-1 ${open ? "border-gold-darker bg-surface" : "border-line"} ${markClass(mark)}`}>
      <span className="flex flex-wrap items-center gap-2">
        <button type="button" aria-current={open || undefined} className={`${TEXT_BUTTON_CLASS} text-left`} onClick={() => onOpen(version.key)}>
          {name}
        </button>
        <MarkWord kind={mark} />
      </span>
      {withDefault && !version.removed ? (
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="radio" name="shown-by-default" className={COMPACT_CHOICE_INPUT_CLASS} checked={doc.displayKey === version.key} onChange={() => update((d) => setDisplay(d, version.key))} aria-label={`Show ${name} by default`} />
          Shown by default
        </label>
      ) : null}
    </li>
  );
}

/**
 * The left column of the lyric page (HSA-369): the work, its versions of the words (with the one
 * shown by default) and of the tune, each opened in the centre. The passages follow (`PassageList`).
 */
export function VersionList(props: Props) {
  const { data } = props;
  return (
    <div className="flex flex-col gap-5">
      <section aria-labelledby="the-work" className="flex flex-col gap-1">
        <h2 id="the-work" className={HEADING}>
          The work
        </h2>
        <p className="font-semibold">{data.title}</p>
        <TextLink href={`/admin/works/${data.workId}`}>Work editor: titles, credits, dates</TextLink>
      </section>
      <VersionGroup {...props} of="WORDS" />
      <VersionGroup {...props} of="TUNE" />
    </div>
  );
}
