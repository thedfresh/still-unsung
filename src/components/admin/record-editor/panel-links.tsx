"use client";

import { IconAction } from "@/components/admin/ui/icon-action";
import type { Choice, CitationRow, ExternalIdRow, PanelDraft } from "@/lib/records/edit-types";
import { CARD, choiceOptions, dropRow, fresh, ListButton, patchRow, SelectField, Section, TextField, type Update } from "./controls";
import type { PanelProps } from "./panel-props";
import { citedAspects, RecordCite } from "./record-cite";

/**
 * The citations of a part of a record that has its own (a place's name, a band's member): the
 * show editor's cite form, with the part's citations listed in it (HSA-454). `noun` names the
 * part in the labels ("member 2").
 */
export function PartCitations<D extends { citations: CitationRow[] }>({ rows, noun, update, aspects }: { rows: CitationRow[]; noun: string; update: Update<D>; aspects: Array<[string, string]> }) {
  return <RecordCite name={noun} aspects={citedAspects(aspects)} rows={rows} change={(edit) => update((d) => ({ ...d, citations: edit(d.citations) }))} />;
}

/** The record's citations, in the one cite form: a source found by name (or made new), a recording found by its show's date, or a contributor. */
export function CitationsSection<D extends PanelDraft>({ draft, update, data }: PanelProps<D>) {
  return (
    <Section id="citations" title="Citations">
      <RecordCite name="this record" aspects={citedAspects(data.aspects)} rows={draft.citations} change={(edit) => update((d) => ({ ...d, citations: edit(d.citations) }))} />
    </Section>
  );
}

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
 * The outside IDs of a record: each row's system and value, both editable, and its Remove (a
 * stored row is marked for deletion, with Keep to take it back; a new row leaves the list); then
 * "Add an outside ID". A row's number is its place in the whole list, so the form and the review
 * of a draft number the rows the same way. Every record editor uses it, and the show editor's
 * record panel (HSA-360).
 */
export function ExternalIdList({ rows, systems, of = "", onAdd, onPatch, onRemove, onKeep }: ExternalIdListProps) {
  return (
    <>
      {rows.length === 0 ? <p>No outside IDs.</p> : null}
      <ul className="flex flex-col gap-3">
        {rows.map((row, index) => (
          <li key={row.key} className={CARD}>
            {row.removed ? (
              <>
                <span className="line-through">
                  Outside ID {index + 1}
                  {of}: {row.value}
                </span>
                <button type="button" className="self-start underline" aria-label={`Keep outside ID ${index + 1}${of}`} onClick={() => onKeep(row.key)}>
                  Keep
                </button>
              </>
            ) : (
              <>
                <SelectField label={`System of outside ID ${index + 1}${of}`} value={String(row.linkSystemId)} onChange={(v) => onPatch(row.key, { linkSystemId: Number(v) })} options={choiceOptions(systems)} />
                <TextField label={`Value of outside ID ${index + 1}${of}`} value={row.value} onChange={(value) => onPatch(row.key, { value })} />
                <IconAction icon="remove" words={`Remove outside ID ${index + 1}${of}`} className="self-start" onClick={() => onRemove(row.key)} />
              </>
            )}
          </li>
        ))}
      </ul>
      {systems.length > 0 ? <ListButton label={`Add an outside ID${of}`} onClick={onAdd} /> : null}
    </>
  );
}

/** Outside IDs of the record. Its mentions are in the notes card, with the panel the show editor uses. */
export function LinksSection<D extends PanelDraft>(props: PanelProps<D>) {
  const { draft, update, data } = props;
  return (
    <Section id="links" title="Outside IDs">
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
