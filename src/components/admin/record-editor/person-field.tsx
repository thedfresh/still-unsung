"use client";

import { RecordPicker } from "@/components/admin/record-picker";

/** The person a row names: the picker with the row's ID and label. `onChange` gets the new ID and label (null and "" for none). */
export function PersonField({ label, emptyText, clearable, personId, personLabel, onChange }: { label: string; emptyText: string; clearable?: boolean; personId: number | null; personLabel: string; onChange: (patch: { personId: number | null; personLabel: string }) => void }) {
  return (
    <RecordPicker
      kind="person"
      label={label}
      emptyText={emptyText}
      clearable={clearable}
      value={personId === null ? null : { id: personId, label: personLabel }}
      onChange={(choice) => onChange({ personId: choice?.id ?? null, personLabel: choice?.label ?? "" })}
    />
  );
}
