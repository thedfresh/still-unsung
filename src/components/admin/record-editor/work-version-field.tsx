"use client";

import { useEffect, useState } from "react";
import { workVersionsAction } from "@/app/admin/picker-action";
import { ChoicePicker, type PickChoice } from "@/components/admin/ui/choice-picker";
import { versionChoiceLabel } from "@/lib/data/wording/passages";
import type { EditVersion } from "@/lib/shows/edit-types";

/** What the field says when the list of versions cannot be read. */
const LOAD_FAILED = "The versions of this work could not be read. Try again.";

/**
 * A picker of one work's versions, by name and kind (HSA-455). The source editor's content rows
 * use it, and the work-linked fields of other editors can. `value` is the version's stored ID as
 * text, and "" means none. The list is read when the work changes. Until it loads, a stored
 * version shows under `savedLabel`, which the server gives with the draft, so the value is never
 * dropped. A stored version that the work's list does not hold shows as a mistake.
 */
export function WorkVersionField({ label, workId, value, savedLabel, onChange }: { label: string; workId: number | null; value: string; savedLabel: string; onChange: (value: string) => void }) {
  const [found, setFound] = useState<{ workId: number; versions: EditVersion[] | null } | null>(null);
  useEffect(() => {
    if (workId === null) return;
    let live = true;
    void workVersionsAction({ workIds: [workId] }).then(
      (result) => {
        if (live) setFound({ workId, versions: result.ok ? result.data : null });
      },
      () => {
        if (live) setFound({ workId, versions: null });
      },
    );
    return () => {
      live = false;
    };
  }, [workId]);
  const loaded = found !== null && found.workId === workId;
  const failed = loaded && found.versions === null;
  const versions = loaded ? (found.versions ?? []) : [];
  const choices: PickChoice[] = versions.map((version) => ({ key: String(version.id), label: versionChoiceLabel({ name: version.label, versionOf: version.versionOf === "TUNE" ? "TUNE" : "WORDS" }) }));
  const foreign = value !== "" && loaded && !failed && !choices.some((choice) => choice.key === value);
  if (value !== "" && !choices.some((choice) => choice.key === value)) {
    choices.push({ key: value, label: foreign ? `${savedLabel || "This version"} (not a version of this work)` : savedLabel || "The saved version" });
  }
  return (
    <div className="flex flex-col gap-1">
      {/* No "+ New": a version is made in the work's versions on the lyric page. */}
      <ChoicePicker label={label} word="version" value={value === "" ? null : value} choices={choices} emptyText="No version" onPick={(key) => onChange(key ?? "")} />
      {failed ? (
        <p role="alert" className="text-small text-danger">
          {LOAD_FAILED}
        </p>
      ) : null}
      {foreign ? (
        <p role="alert" className="text-small text-danger">
          This version belongs to another work. Pick a version of this work.
        </p>
      ) : null}
    </div>
  );
}
