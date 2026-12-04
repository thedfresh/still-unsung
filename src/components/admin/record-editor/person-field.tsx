"use client";

import { RecordPicker } from "@/components/admin/record-picker";

/**
 * The person a row names: the picker with the row's ID and label. `onChange` gets the new ID and
 * label (null and "" for none). `onNew` (item 152) turns on "+ new person" and gets the typed name.
 */
export function PersonField({ label, emptyText, clearable, personId, personLabel, onChange, onNew }: { label: string; emptyText: string; clearable?: boolean; personId: number | null; personLabel: string; onChange: (patch: { personId: number | null; personLabel: string }) => void; onNew?: (name: string) => void }) {
  return (
    <RecordPicker
      kind="person"
      label={label}
      emptyText={emptyText}
      clearable={clearable}
      onNew={onNew}
      value={personId === null ? null : { id: personId, label: personLabel }}
      onChange={(choice) => onChange({ personId: choice?.id ?? null, personLabel: choice?.label ?? "" })}
    />
  );
}
