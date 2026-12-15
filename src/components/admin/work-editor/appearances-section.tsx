"use client";

import { RecordPicker } from "@/components/admin/record-picker";
import { AddRow, dropRow, patchRow, Section, TextField } from "@/components/admin/record-editor/controls";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { ListRow, RowList } from "@/components/admin/ui/list-row";
import type { AppearanceRow } from "@/lib/works/edit-types";
import type { EditorProps } from "./editor-props";
import { countNote } from "@/lib/data/wording/record-groups";
import { itemNamesByKey } from "@/lib/data/labels/item-label";

/** One source the work is on, called by the source ("Invented Album"), or "the new source" before one is picked. The order belongs to the source, so the row has no Move here. */
function AppearanceCard({ row, name, index, count, props }: { row: AppearanceRow; name: string; index: number; count: number; props: EditorProps }) {
  const { update, data } = props;
  const set = (patch: Partial<AppearanceRow>) => update((d) => ({ ...d, appearances: patchRow(d.appearances, row.key, patch) }));
  return (
    <ListRow rowKey={row.key} name={name} index={index} count={count} added={row.id === null} onDelete={() => update((d) => ({ ...d, appearances: dropRow(d.appearances, row.key) }))}>
      <div className="min-w-48 flex-1">
        {row.id === null ? (
          // No "+ New": the work draft makes new sources for citations only.
          <RecordPicker
            kind="source"
            label={`Which source ${name} is`}
            emptyText="No source yet"
            clearable={false}
            value={row.sourceId === null ? null : { id: row.sourceId, label: row.sourceLabel }}
            onChange={(choice) => set({ sourceId: choice?.id ?? null, sourceLabel: choice?.label ?? "", sourceKind: "" })}
          />
        ) : (
          // A stored row keeps its source: its order belongs to that source. To move it, remove it and add the other source.
          <p className="pb-2 font-medium">{row.sourceLabel}</p>
        )}
        {row.sourceKind ? <p className="text-small">Kind: {row.sourceKind}</p> : null}
      </div>
      {data.creditVersions.length > 0 ? (
        <div className="min-w-48 flex-1">
          {/* No "+ New": a version is made in the work's versions on the lyric page. */}
          <ChoicePicker
            label={`Version on ${name}`}
            word="version"
            value={row.versionId === null ? null : String(row.versionId)}
            choices={data.creditVersions.map((v) => ({ key: String(v.id), label: v.label }))}
            emptyText="The work itself"
            onPick={(key) => set({ versionId: key === null ? null : Number(key) })}
          />
        </div>
      ) : null}
      <div className="w-56 min-w-0">
        <TextField label={`Where in ${name}`} value={row.place} onChange={(place) => set({ place })} hint="A track, a page or a date." />
      </div>
    </ListRow>
  );
}

/** The albums and books the work is on: the same links as a source's Contents, edited from the work's side. */
export function AppearancesSection(props: EditorProps) {
  const { draft } = props;
  // A draft kept before this section has no list: every change starts from an empty one.
  const update: EditorProps["update"] = (change) => props.update((d) => change({ ...d, appearances: d.appearances ?? [] }));
  const shown = (draft.appearances ?? []).filter((row) => !row.removed);
  const names = itemNamesByKey(shown, (row) => row.sourceLabel, "source");
  return (
    <Section id="appears-on" title="Appears on" kind="sources" note={countNote(shown.length, "source")}>
      <p>The albums and books that carry this work, by the date of the source. The order inside a source is set in the Contents of that source.</p>
      {shown.length === 0 ? <p>Not on any source.</p> : null}
      <RowList label="Appears on">
        {shown.map((row, index) => (
          <AppearanceCard key={row.key} row={row} name={names.get(row.key) ?? "the new source"} index={index} count={shown.length} props={{ ...props, update }} />
        ))}
      </RowList>
      <AddRow list="appearances" label="Add a source" update={update} row={{ sourceId: null, sourceLabel: "", sourceKind: "", versionId: null, place: "" }} />
    </Section>
  );
}
