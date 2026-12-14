"use client";

import { useEffect, useState, type ReactNode } from "react";
import { workVersionsAction } from "@/app/admin/picker-action";
import type { DraftSegment } from "@/lib/shows/draft";
import type { SegmentDraft } from "@/lib/shows/edit-edits";
import type { EditChoice, EditVersion } from "@/lib/shows/edit-types";
import { ChoicePicker, type PickChoice } from "@/components/admin/ui/choice-picker";

/** The works whose versions the row may name: its work, and where its words and tune come from (save rule 13). */
function worksOf(segment: DraftSegment): EditChoice[] {
  const { values } = segment;
  const all = [values.workId === null ? null : { id: values.workId, label: segment.workLabel ?? "" }, values.wordsFrom, values.tuneFrom];
  return all.filter((work, at): work is EditChoice => work !== null && all.findIndex((other) => other?.id === work.id) === at);
}

/** The choices of one version picker: the versions of that kind, and the one picked now. None picked is "Not determined". */
function choicesOf(versions: EditVersion[], of: string, picked: EditChoice | null, works: EditChoice[]): PickChoice[] {
  const workName = (id: number) => works.find((work) => work.id === id)?.label ?? "";
  const named = (version: EditVersion): PickChoice => ({ key: String(version.id), label: works.length > 1 ? `${workName(version.workId)}: ${version.label}` : version.label });
  const choices = versions.filter((version) => version.versionOf === of).map(named);
  if (picked && !choices.some((choice) => choice.key === String(picked.id))) choices.push({ key: String(picked.id), label: picked.label });
  return choices;
}

/**
 * The version of the words and of the tune (items 26, 60), each on the picker line (HSA-513):
 * none picked means not determined. The choices are the versions of the row's works, read when the works change.
 * `after` ends the line (the cite mark). `only` shows one of the two (HSA-534: the words version
 * sits in the "Words sung" card's strip, the tune version in "How it was played").
 */
export function VersionChoices({ segment, onChange, after, only }: { segment: DraftSegment; onChange: (patch: Partial<SegmentDraft>) => void; after?: ReactNode; only?: "WORDS" | "TUNE" }) {
  const works = worksOf(segment);
  const ids = works.map((work) => work.id);
  const idsKey = ids.join(",");
  const [found, setFound] = useState<{ key: string; versions: EditVersion[] }>({ key: "", versions: [] });
  useEffect(() => {
    if (idsKey === "") return;
    let live = true;
    void workVersionsAction({ workIds: idsKey.split(",").map(Number) }).then((result) => {
      if (live && result.ok) setFound({ key: idsKey, versions: result.data });
    });
    return () => {
      live = false;
    };
  }, [idsKey]);
  const versions = found.key === idsKey ? found.versions : [];
  const pick = (of: EditVersion[], value: string | null): EditChoice | null => {
    const version = of.find((v) => String(v.id) === value);
    return version ? { id: version.id, label: version.label } : null;
  };
  const { wordsVersion, tuneVersion } = segment.values;
  // A version picked before stays a choice, so the list never drops the stored value.
  const known = [...versions, ...[wordsVersion, tuneVersion].flatMap((v) => (v ? [{ id: v.id, workId: 0, label: v.label, versionOf: "" }] : []))];
  // No "+ New" on either: the show draft cannot make a version; the work's lyric page makes one.
  const words = <ChoicePicker label="Version of the words" word="words version" value={wordsVersion ? String(wordsVersion.id) : null} choices={choicesOf(versions, "WORDS", wordsVersion, works)} emptyText="Not determined" onPick={(v) => onChange({ wordsVersion: pick(known, v) })} after={only === "WORDS" ? after : undefined} />;
  const tune = <ChoicePicker label="Version of the tune" word="tune version" value={tuneVersion ? String(tuneVersion.id) : null} choices={choicesOf(versions, "TUNE", tuneVersion, works)} emptyText="Not determined" onPick={(v) => onChange({ tuneVersion: pick(known, v) })} after={only === "WORDS" ? undefined : after} />;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {only === "TUNE" ? null : words}
      {only === "WORDS" ? null : tune}
    </div>
  );
}
