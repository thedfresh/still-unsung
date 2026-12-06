"use client";

import { useEffect, useState, type ReactNode } from "react";
import { workVersionsAction } from "@/app/admin/picker-action";
import type { DraftSegment } from "@/lib/shows/draft";
import type { SegmentDraft } from "@/lib/shows/edit-edits";
import type { EditChoice, EditVersion } from "@/lib/shows/edit-types";
import { InlineChoice } from "@/components/admin/ui/choice-select";

/** The works whose versions the row may name: its work, and where its words and tune come from (save rule 13). */
function worksOf(segment: DraftSegment): EditChoice[] {
  const { values } = segment;
  const all = [values.workId === null ? null : { id: values.workId, label: segment.workLabel ?? "" }, values.wordsFrom, values.tuneFrom];
  return all.filter((work, at): work is EditChoice => work !== null && all.findIndex((other) => other?.id === work.id) === at);
}

/** The options of one version choice: "not determined", the versions of that kind, and the one picked now. */
function optionsOf(versions: EditVersion[], of: string, picked: EditChoice | null, works: EditChoice[]): Array<[string, string]> {
  const workName = (id: number) => works.find((work) => work.id === id)?.label ?? "";
  const named = (version: EditVersion): [string, string] => [String(version.id), works.length > 1 ? `${workName(version.workId)}: ${version.label}` : version.label];
  const options = versions.filter((version) => version.versionOf === of).map(named);
  if (picked && !options.some(([id]) => id === String(picked.id))) options.push([String(picked.id), picked.label]);
  return [["", "Not determined"], ...options];
}

/** A version select: sized to its content, at most about 220 px. */
const VERSION_SELECT = "max-w-[13.75rem]";

/**
 * The version of the words and of the tune (items 26, 60), on one line: blank means not
 * determined. The choices are the versions of the row's works, read when the works change.
 * `after` ends the line (the cite mark).
 */
export function VersionChoices({ segment, onChange, after }: { segment: DraftSegment; onChange: (patch: Partial<SegmentDraft>) => void; after?: ReactNode }) {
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
  const pick = (of: EditVersion[], value: string): EditChoice | null => {
    const version = of.find((v) => String(v.id) === value);
    return version ? { id: version.id, label: version.label } : null;
  };
  const { wordsVersion, tuneVersion } = segment.values;
  // A version picked before stays a choice, so the list never drops the stored value.
  const known = [...versions, ...[wordsVersion, tuneVersion].flatMap((v) => (v ? [{ id: v.id, workId: 0, label: v.label, versionOf: "" }] : []))];
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
      <InlineChoice label="Version of the words" className={VERSION_SELECT} options={optionsOf(versions, "WORDS", wordsVersion, works)} value={wordsVersion ? String(wordsVersion.id) : ""} onChange={(v) => onChange({ wordsVersion: pick(known, v) })} />
      <InlineChoice label="Version of the tune" className={VERSION_SELECT} options={optionsOf(versions, "TUNE", tuneVersion, works)} value={tuneVersion ? String(tuneVersion.id) : ""} onChange={(v) => onChange({ tuneVersion: pick(known, v) })} />
      {after}
    </div>
  );
}
