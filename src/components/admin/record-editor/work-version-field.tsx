"use client";

import { useEffect, useState } from "react";
import { workVersionsAction } from "@/app/admin/picker-action";
import { SelectField } from "@/components/admin/record-editor/controls";
import type { EditVersion } from "@/lib/shows/edit-types";

/**
 * A picker of one work's versions, by name (HSA-455). The source editor's content rows use it,
 * and the work-linked fields of other editors can. `value` is the version's stored ID as text, and
 * "" means none. The names are read when the work changes. A stored version that the list does not
 * hold yet keeps its place as "The saved version", so the value is never dropped.
 */
export function WorkVersionField({ label, workId, value, onChange }: { label: string; workId: number | null; value: string; onChange: (value: string) => void }) {
  const [found, setFound] = useState<{ workId: number; versions: EditVersion[] } | null>(null);
  useEffect(() => {
    if (workId === null) return;
    let live = true;
    void workVersionsAction({ workIds: [workId] }).then((result) => {
      if (live && result.ok) setFound({ workId, versions: result.data });
    });
    return () => {
      live = false;
    };
  }, [workId]);
  const versions = found && found.workId === workId ? found.versions : [];
  const options: Array<[string, string]> = [["", "No version"], ...versions.map((version): [string, string] => [String(version.id), version.label])];
  if (value !== "" && !options.some(([id]) => id === value)) options.push([value, "The saved version"]);
  return <SelectField label={label} value={value} onChange={onChange} options={options} />;
}
