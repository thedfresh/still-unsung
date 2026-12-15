"use client";

import { ListRow, RowList } from "@/components/admin/ui/list-row";
import { useSettledWords } from "@/components/admin/ui/settled-words";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { Choice, ExternalIdRow, PanelDraft } from "@/lib/records/edit-types";
import { choiceOptions, dropRow, fresh, ListButton, patchRow, SelectField, Section, TextField } from "./controls";
import type { PanelProps } from "./panel-props";
import { countNote } from "@/lib/data/wording/record-groups";
import { WholeRecordCite } from "./record-cite";
import { capitalFirst } from "@/lib/data/labels/item-label";
import { externalIdRowNames } from "@/lib/records/record-panel";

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
 * back; a new row leaves the list); then "+ Add an outside ID". A row is called by its system
 * ("the Archive.org ID"), from the whole list, so the form and the review of a draft call a row the
 * same (`externalIdRowNames`). Every record editor uses it, and the show editor's record panel
 * (HSA-360).
 */
export function ExternalIdList({ rows, systems, of = "", onAdd, onPatch, onRemove, onKeep }: ExternalIdListProps) {
  // Each row by its system and value as they were when it showed, so its label holds still while they change (HSA-541).
  const system = useSettledWords(rows, (row) => String(row.linkSystemId));
  const value = useSettledWords(rows, (row) => row.value);
  const names = externalIdRowNames(
    rows.map((row) => ({ ...row, linkSystemId: Number(system(row)), value: value(row) })),
    systems,
  );
  return (
    <>
      {rows.length === 0 ? <p>No outside IDs.</p> : null}
      <RowList>
        {rows.map((row, index) => {
          const name = `${names.get(row.key) ?? "the outside ID"}${of}`;
          return (
            // The outside IDs have no order: a row has no Move. A removed row has no menu, only Keep.
            <ListRow key={row.key} rowKey={row.key} name={name} index={index} count={rows.length} added={row.id === null} onDelete={row.removed ? undefined : () => onRemove(row.key)}>
              {row.removed ? (
                <>
                  <span className="pb-2 line-through">
                    {capitalFirst(name)}: {row.value}
                  </span>
                  <button type="button" className={`${TEXT_BUTTON_CLASS} pb-2`} aria-label={`Keep ${name}`} onClick={() => onKeep(row.key)}>
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <SelectField label={`System of ${name}`} value={String(row.linkSystemId)} onChange={(v) => onPatch(row.key, { linkSystemId: Number(v) })} options={choiceOptions(systems)} />
                  <div className="min-w-48 flex-1">
                    <TextField label={`Value of ${name}`} value={row.value} onChange={(value) => onPatch(row.key, { value })} />
                  </div>
                </>
              )}
            </ListRow>
          );
        })}
      </RowList>
      {systems.length > 0 ? <ListButton label={`Add an outside ID${of}`} onClick={onAdd} /> : null}
    </>
  );
}

/**
 * The Sources card under the page text (HSA-536): the record's sources as a whole, by the cite
 * mark, then its outside IDs.
 */
export function SourcesCard<D extends PanelDraft>({ noun, ...props }: PanelProps<D> & { noun: string }) {
  return (
    <Section id="sources" title="Sources" kind="sources" half>
      <WholeRecordCite noun={noun} draft={props.draft} update={props.update} />
      <h3 className="text-small font-semibold">Outside IDs</h3>
      <OutsideIds {...props} />
    </Section>
  );
}

/** The outside-ID list of a record's draft. */
function OutsideIds<D extends PanelDraft>({ draft, update, data }: PanelProps<D>) {
  return (
    <ExternalIdList
      rows={draft.externalIds}
      systems={data.linkSystems}
      onAdd={() => update((d) => ({ ...d, externalIds: [...d.externalIds, { ...fresh("externalIds"), linkSystemId: data.linkSystems[0]?.id ?? 0, value: "" }] }))}
      onPatch={(key, patch) => update((d) => ({ ...d, externalIds: patchRow<ExternalIdRow>(d.externalIds, key, patch) }))}
      onRemove={(key) => update((d) => ({ ...d, externalIds: dropRow(d.externalIds, key) }))}
      onKeep={(key) => update((d) => ({ ...d, externalIds: dropRow(d.externalIds, key, false) }))}
    />
  );
}

/** Outside IDs of the record. Its mentions are in the notes card, with the panel the show editor uses. */
export function LinksSection<D extends PanelDraft>(props: PanelProps<D>) {
  const { draft } = props;
  return (
    <Section id="links" title="Outside IDs" kind="sources" note={countNote(draft.externalIds.filter((row) => !row.removed).length, "outside ID")}>
      <OutsideIds {...props} />
    </Section>
  );
}
