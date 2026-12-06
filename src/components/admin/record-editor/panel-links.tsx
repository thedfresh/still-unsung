"use client";

import { REMOVE_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { Choice, CitationRow, ExternalIdRow, PanelDraft, ReferenceRow } from "@/lib/records/edit-types";
import { AddRow, CARD, CERTAINTIES, choiceOptions, dropRow, fresh, ListButton, patchRow, RemoveRow, SelectField, Section, TextField, words, type Update } from "./controls";
import type { PanelProps } from "./panel-props";

const TARGETS: Array<[string, string]> = [
  ["source", "Source"],
  ["recording", "Recording"],
  ["contributor", "Contributor"],
];

/**
 * The citations of a part of a record that has its own (a place's name, a band's member): the
 * cards of the kept ones, then the button that cites a source. `noun` names the part in the labels ("member 2").
 */
export function PartCitations<D extends Pick<PanelDraft, "citations">>({ rows, noun, update, aspects }: { rows: CitationRow[]; noun: string; update: Update<D>; aspects: Array<[string, string]> }) {
  return (
    <>
      <ul className="flex flex-col gap-3">
        {rows
          .filter((citation) => !citation.removed)
          .map((citation, i) => (
            <CitationCard key={citation.key} row={citation} index={i} update={update} aspects={aspects} />
          ))}
      </ul>
      <AddRow list="citations" label={`Cite a source for ${noun}`} update={update} row={{ aspect: "", kind: "source", target: "", targetLabel: "", place: "", citedOn: "", excerpt: "", note: "" }} />
    </>
  );
}

/** One citation of a record, or of a part of a record that has its own citations (a place's name). */
export function CitationCard<D extends Pick<PanelDraft, "citations">>({ row, index, update, aspects }: { row: CitationRow; index: number; update: Update<D>; aspects: Array<[string, string]> }) {
  const set = (patch: Partial<CitationRow>) => update((d) => ({ ...d, citations: patchRow(d.citations, row.key, patch) }));
  return (
    <li className={CARD}>
      {row.id !== null ? (
        <>
          <p>
            Citation {index + 1}: {row.kind} {row.targetLabel}
            {row.place ? `, ${row.place}` : ""}
            {row.citedOn ? `, cited on ${row.citedOn}` : ""}. To change it, remove it and add a new one.
          </p>
          {row.excerpt ? <p className="text-small">Excerpt (private): &quot;{row.excerpt}&quot;</p> : null}
        </>
      ) : (
        <>
          {aspects.length > 1 ? <SelectField label={`Aspect of citation ${index + 1}`} value={row.aspect} onChange={(aspect) => set({ aspect })} options={aspects} /> : null}
          <SelectField label={`Citation ${index + 1} names a`} value={row.kind} onChange={(kind) => set({ kind: kind as CitationRow["kind"] })} options={TARGETS} />
          <TextField label={`${words(row.kind)} ID of citation ${index + 1}`} inputMode="numeric" value={row.target} onChange={(target) => set({ target })} />
          <TextField label={`Page or time of citation ${index + 1}`} value={row.place} onChange={(place) => set({ place })} />
          <TextField label={`Cited on of citation ${index + 1} (YYYY-MM-DD, optional)`} value={row.citedOn} onChange={(citedOn) => set({ citedOn })} />
          <TextField label={`Excerpt of citation ${index + 1}, private (optional)`} value={row.excerpt} onChange={(excerpt) => set({ excerpt })} />
          <TextField label={`Note on citation ${index + 1}: how strong is it`} value={row.note} onChange={(note) => set({ note })} />
        </>
      )}
      <RemoveRow list="citations" rowKey={row.key} label={`Remove citation ${index + 1}`} update={update} />
    </li>
  );
}

/** Citations: one fact at a time, from a source, a recording or a contributor. */
export function CitationsSection<D extends PanelDraft>({ draft, update, data }: PanelProps<D>) {
  const shown = draft.citations.filter((c) => !c.removed);
  return (
    <Section id="citations" title="Citations">
      {shown.length === 0 ? <p>No citations.</p> : null}
      <ul className="flex flex-col gap-3">
        {shown.map((row, index) => (
          <CitationCard key={row.key} row={row} index={index} update={update} aspects={data.aspects} />
        ))}
      </ul>
      <AddRow list="citations" label="Add a citation" update={update} row={{ aspect: "", kind: "source", target: "", targetLabel: "", place: "", citedOn: "", excerpt: "", note: "" }} />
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
                <button type="button" className={`${REMOVE_BUTTON_CLASS} self-start`} aria-label={`Remove outside ID ${index + 1}${of}`} title={`Remove outside ID ${index + 1}${of}`} onClick={() => onRemove(row.key)}>
                  ×
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
      {systems.length > 0 ? <ListButton label={`Add an outside ID${of}`} onClick={onAdd} /> : null}
    </>
  );
}

function ReferenceCard<D extends PanelDraft>({ row, index, props }: { row: ReferenceRow; index: number; props: PanelProps<D> }) {
  const { update, data } = props;
  const set = (patch: Partial<ReferenceRow>) => update((d) => ({ ...d, references: patchRow(d.references, row.key, patch) }));
  const kind = data.referenceKinds.find((k) => k.id === row.referenceKindId)?.label ?? "";
  return (
    <li className={CARD}>
      {row.id !== null ? (
        <p>
          {kind}: {row.targetLabel}. To change it, remove it and add a new one.
        </p>
      ) : (
        <>
          <SelectField label={`Kind of reference ${index + 1}`} value={String(row.referenceKindId)} onChange={(v) => set({ referenceKindId: Number(v) })} options={choiceOptions(data.referenceKinds)} />
          <TextField label={`Record ID that reference ${index + 1} points at`} inputMode="numeric" value={row.target} onChange={(target) => set({ target })} />
          <SelectField label={`How sure is reference ${index + 1}`} value={row.certainty} onChange={(certainty) => set({ certainty })} options={CERTAINTIES} />
          <TextField label={`Note on reference ${index + 1}`} value={row.note} onChange={(note) => set({ note })} />
        </>
      )}
      <RemoveRow list="references" rowKey={row.key} label={`Remove reference ${index + 1}`} update={update} />
    </li>
  );
}

/** Outside IDs and references out from the record. */
export function LinksSection<D extends PanelDraft>(props: PanelProps<D>) {
  const { draft, update, data } = props;
  const refs = draft.references.filter((r) => !r.removed);
  return (
    <Section id="links" title="Outside IDs and references">
      <h3 className="text-lg font-semibold">Outside IDs</h3>
      <ExternalIdList
        rows={draft.externalIds}
        systems={data.linkSystems}
        onAdd={() => update((d) => ({ ...d, externalIds: [...d.externalIds, { ...fresh("externalIds"), linkSystemId: data.linkSystems[0]?.id ?? 0, value: "" }] }))}
        onPatch={(key, patch) => update((d) => ({ ...d, externalIds: patchRow<ExternalIdRow>(d.externalIds, key, patch) }))}
        onRemove={(key) => update((d) => ({ ...d, externalIds: dropRow(d.externalIds, key) }))}
        onKeep={(key) => update((d) => ({ ...d, externalIds: dropRow(d.externalIds, key, false) }))}
      />
      <h3 className="text-lg font-semibold">References</h3>
      {refs.length === 0 ? <p>No references.</p> : null}
      <ul className="flex flex-col gap-3">
        {refs.map((row, index) => (
          <ReferenceCard key={row.key} row={row} index={index} props={props} />
        ))}
      </ul>
      <AddRow list="references" label="Add a reference" update={update} row={{ target: "", targetLabel: "", referenceKindId: data.referenceKinds[0]?.id ?? 0, certainty: "CONFIRMED", note: "" }} />
    </Section>
  );
}
