"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import { AddRow, CARD, choiceOptions, patchRow, RemoveRow, SelectField, Section, TextField } from "@/components/admin/record-editor/controls";
import type { AppearanceRow } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";

function AppearanceCard({ row, index, props }: { row: AppearanceRow; index: number; props: EditorProps }) {
  const { update, data } = props;
  const set = (patch: Partial<AppearanceRow>) => update((d) => ({ ...d, appearances: patchRow(d.appearances, row.key, patch) }));
  return (
    <li className={CARD}>
      <RecordPicker
        kind="source"
        label={`Source of appearance ${index + 1}`}
        emptyText="No source yet"
        clearable={false}
        value={row.sourceId === null ? null : { id: row.sourceId, label: row.sourceLabel }}
        onChange={(choice) => set({ sourceId: choice?.id ?? null, sourceLabel: choice?.label ?? "", sourceKind: "" })}
      />
      {row.sourceKind ? <p>Kind: {row.sourceKind}</p> : null}
      {data.creditVersions.length > 0 ? (
        <SelectField
          label={`Version of appearance ${index + 1}`}
          value={row.versionId === null ? "" : String(row.versionId)}
          onChange={(value) => set({ versionId: value === "" ? null : Number(value) })}
          options={[["", "The work itself"], ...choiceOptions(data.creditVersions)]}
        />
      ) : null}
      <TextField label={`Where in the source, appearance ${index + 1}`} value={row.place} onChange={(place) => set({ place })} hint="A track, a page or a date." />
      <RemoveRow list="appearances" rowKey={row.key} label={`Remove appearance ${index + 1}`} update={update} />
    </li>
  );
}

/** The albums and books the work is on: the same links as a source's Contents, edited from the work's side. */
export function AppearancesSection(props: EditorProps) {
  const { draft, update } = props;
  const shown = (draft.appearances ?? []).filter((row) => !row.removed);
  return (
    <Section id="appears-on" title="Appears on">
      <p>The albums and books that carry this work, by the date of the source. The order inside a source is set in the Contents of that source.</p>
      {shown.length === 0 ? <p>Not on any source.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <AppearanceCard key={row.key} row={row} index={index} props={props} />
        ))}
      </ul>
      <AddRow list="appearances" label="Add a source" update={update} row={{ sourceId: null, sourceLabel: "", sourceKind: "", versionId: null, place: "" }} />
    </Section>
  );
}
