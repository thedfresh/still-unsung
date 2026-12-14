"use client";

import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { Choice, ExternalIdRow, PanelDraft } from "@/lib/records/edit-types";
import { choiceOptions, dropRow, fresh, ListButton, patchRow, SelectField, Section, TextField } from "./controls";
import type { PanelProps } from "./panel-props";
import { countPart, summaryWords } from "@/lib/data/wording/record-groups";

/** What the outside-ID list needs: the rows, the systems to pick from, and the three steps on the draft. */
export interface ExternalIdListProps {
  rows: ExternalIdRow[];
  systems: Choice[];
  /** The record in words, after each control's name, so each is unique on a page that edits several: " of the show". */
  of?: string;
  onAdd: () => void;
  onPatch: (key: string, patch: Partial<Pick<ExternalIdRow, "linkSystemId" | "value">>) => void;
  onRemove: (key: string) => void;
  /** Take back the removal of a stored row. */
  onKeep: (key: string) => void;
}

/**
 * The outside IDs of a record, in the one row pattern (HSA-511): each row's system and value, both
 * editable, and Delete in its ⋯ menu (a stored row is marked for deletion, with Keep to take it
 * back; a new row leaves the list); then "+ Add an outside ID". A row's number is its place in the whole list, so the form and the review
 * of a draft number the rows the same way. Every record editor uses it, and the show editor's
 * record panel (HSA-360).
 */
export function ExternalIdList({ rows, systems, of = "", onAdd, onPatch, onRemove, onKeep }: ExternalIdListProps) {
  return (
    <>
      {rows.length === 0 ? <p>No outside IDs.</p> : null}
      <RowList>
        {rows.map((row, index) => (
          // The outside IDs have no order: a row has no Move. A removed row has no menu, only Keep.
          <ListRow key={row.key} rowKey={row.key} name={`outside ID ${index + 1}${of}`} index={index} count={rows.length} onDelete={row.removed ? undefined : () => onRemove(row.key)}>
            {row.removed ? (
              <>
                <span className="pb-2 line-through">
                  Outside ID {index + 1}
                  {of}: {row.value}
                </span>
                <button type="button" className={`${TEXT_BUTTON_CLASS} pb-2`} aria-label={`Keep outside ID ${index + 1}${of}`} onClick={() => onKeep(row.key)}>
                  Keep
                </button>
              </>
            ) : (
              <>
                <SelectField label={`System of outside ID ${index + 1}${of}`} value={String(row.linkSystemId)} onChange={(v) => onPatch(row.key, { linkSystemId: Number(v) })} options={choiceOptions(systems)} />
                <div className="min-w-48 flex-1">
                  <TextField label={`Value of outside ID ${index + 1}${of}`} value={row.value} onChange={(value) => onPatch(row.key, { value })} />
                </div>
              </>
            )}
          </ListRow>
        ))}
      </RowList>
      {systems.length > 0 ? <ListButton label={`Add an outside ID${of}`} onClick={onAdd} /> : null}
    </>
  );
}

/** Outside IDs of the record. Its mentions are in the notes card, with the panel the show editor uses. */
export function LinksSection<D extends PanelDraft>(props: PanelProps<D>) {
  const { draft, update, data } = props;
  return (
    <Section id="links" title="Outside IDs" summary={summaryWords([countPart("Outside IDs", draft.externalIds.filter((row) => !row.removed).length)])} changes={["externalIds"]}>
      <ExternalIdList
        rows={draft.externalIds}
        systems={data.linkSystems}
        onAdd={() => update((d) => ({ ...d, externalIds: [...d.externalIds, { ...fresh("externalIds"), linkSystemId: data.linkSystems[0]?.id ?? 0, value: "" }] }))}
        onPatch={(key, patch) => update((d) => ({ ...d, externalIds: patchRow<ExternalIdRow>(d.externalIds, key, patch) }))}
        onRemove={(key) => update((d) => ({ ...d, externalIds: dropRow(d.externalIds, key) }))}
        onKeep={(key) => update((d) => ({ ...d, externalIds: dropRow(d.externalIds, key, false) }))}
      />
    </Section>
  );
}
