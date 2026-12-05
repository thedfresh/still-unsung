"use client";

import type { CitationRow, ExternalIdRow, PanelDraft, ReferenceRow } from "@/lib/records/edit-types";
import { AddRow, CARD, CERTAINTIES, choiceOptions, patchRow, RemoveRow, SelectField, Section, TextField, words, type Update } from "./controls";
import type { PanelProps } from "./panel-props";

const TARGETS: Array<[string, string]> = [
  ["source", "Source"],
  ["recording", "Recording"],
  ["contributor", "Contributor"],
];

function CitationCard<D extends PanelDraft>({ row, index, update, aspects }: { row: CitationRow; index: number; update: Update<D>; aspects: Array<[string, string]> }) {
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

function ExternalIdCard<D extends PanelDraft>({ row, index, props }: { row: ExternalIdRow; index: number; props: PanelProps<D> }) {
  const { update, data } = props;
  const set = (patch: Partial<ExternalIdRow>) => update((d) => ({ ...d, externalIds: patchRow(d.externalIds, row.key, patch) }));
  const system = data.linkSystems.find((s) => s.id === row.linkSystemId)?.label ?? "";
  return (
    <li className={CARD}>
      {row.id !== null ? (
        <p>
          {system}: {row.value}. To change it, remove it and add a new one.
        </p>
      ) : (
        <>
          <SelectField label={`System of outside ID ${index + 1}`} value={String(row.linkSystemId)} onChange={(v) => set({ linkSystemId: Number(v) })} options={choiceOptions(data.linkSystems)} />
          <TextField label={`Value of outside ID ${index + 1}`} value={row.value} onChange={(value) => set({ value })} />
        </>
      )}
      <RemoveRow list="externalIds" rowKey={row.key} label={`Remove outside ID ${index + 1}`} update={update} />
    </li>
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
  const ids = draft.externalIds.filter((e) => !e.removed);
  const refs = draft.references.filter((r) => !r.removed);
  return (
    <Section id="links" title="Outside IDs and references">
      <h3 className="text-lg font-semibold">Outside IDs</h3>
      {ids.length === 0 ? <p>No outside IDs.</p> : null}
      <ul className="flex flex-col gap-3">
        {ids.map((row, index) => (
          <ExternalIdCard key={row.key} row={row} index={index} props={props} />
        ))}
      </ul>
      <AddRow list="externalIds" label="Add an outside ID" update={update} row={{ linkSystemId: data.linkSystems[0]?.id ?? 0, value: "" }} />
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
