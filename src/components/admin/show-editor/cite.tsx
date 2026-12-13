"use client";

import { useEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { BOX_TOP_CLASS, CloseButton } from "@/components/admin/ui/close-button";
import { CiteForm, type CiteProps } from "@/components/admin/citations/cite-form";
import { CiteMark, type CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { WholeCitePopover } from "@/components/admin/citations/cite-popover";
import { CITED_FACTS, editCitation, removeCitation, type CitationValues } from "@/lib/citations/cite";
import { newPersonNamed } from "@/lib/people/new-person";
import { newSourceNamed } from "@/lib/sources/new-source";
import { newPeopleInDraft } from "@/lib/shows/draft-lineup";
import { citeEach, newSourcesInDraft, withPanel } from "@/lib/shows/draft-panels";
import { citableRecordings } from "@/lib/shows/draft-recordings";
import { useEditor } from "./editor-context";

/** The cite form's ties to the draft, for one record of the show by its key (`show`, `set-<id>`, `seg-<id>`). */
function useCite(recordKey: string, name: string): Omit<CiteProps, "aspects"> {
  const { doc, update, pending, evidence, recentEvidence, recordings, madeNew } = useEditor();
  return {
    name,
    citations: doc.panels[recordKey]?.citations,
    evidence,
    recent: recentEvidence,
    recordings: citableRecordings(recordings, doc.recordings),
    pending,
    makeSource: (title) => newSourceNamed(title, newSourcesInDraft(doc), madeNew.sources),
    makePerson: (name) => newPersonNamed(name, newPeopleInDraft(doc), madeNew.people),
    onAdd: (aspect, values) => update((d) => citeEach(d, [recordKey], aspect, values)),
    onEdit: (key, values) => update((d) => withPanel(d, recordKey, (p) => ({ ...p, citations: editCitation(p.citations, key, values) }))),
    onRemove: (key, removed) => update((d) => withPanel(d, recordKey, (p) => ({ ...p, citations: removeCitation(p.citations, key, removed) }))),
  };
}

/** The cite mark of one fact of a record of the show. `handle` lets a row's "Cite this row" open it. */
export function Cite({ recordKey, name, aspect, context, handle }: { recordKey: string; name: string; aspect: string | null; context?: string; handle?: Ref<CiteMarkHandle> }) {
  return <CiteMark {...useCite(recordKey, name)} aspect={aspect} context={context} handle={handle} />;
}

/**
 * "Cite the whole …" from a ⋯ menu (HSA-355, HSA-501): the cite form of a row, a set or the show,
 * in the one cite popover, under the place where the row draws it. It opens on the whole record
 * (the first aspect, null), with the record's other facts to choose from. Opening moves the focus
 * into it; Close and Escape call `onClose`.
 */
export function RecordCite({ recordKey, name, aspects, onClose }: { recordKey: string; name: string; aspects: readonly (string | null)[]; onClose: () => void }) {
  return <WholeCitePopover {...useCite(recordKey, name)} aspects={aspects} title={`Citations of ${name}`} onClose={onClose} />;
}

/**
 * A panel in the flow under its line, a whole line wide: the ticked rows' "Lineup…" and "Cite
 * ticked…" (HSA-359). Opening moves the focus into it; the close button and Escape call `onClose`.
 */
export function FlowPanel({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => section.current?.focus(), []);
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    onClose();
  };
  return (
    <section ref={section} tabIndex={-1} onKeyDown={onKey} aria-label={label} className={`${BOX_TOP_CLASS} flex w-full basis-full flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3 text-base font-normal`}>
      <CloseButton title={label} onClose={onClose} />
      {children}
    </section>
  );
}

/**
 * "Cite ticked…" (HSA-359): the cite form once, in bulk mode. It adds the same citation, of the
 * chosen fact or of the whole row, to each ticked row through `onAdd`. `name` says which rows.
 */
export function BulkCiteForm({ name, onAdd }: { name: string; onAdd: (aspect: string | null, values: CitationValues) => void }) {
  const { pending, evidence, recentEvidence, recordings, doc } = useEditor();
  const noop = () => undefined;
  return (
    <CiteForm
      bulk
      name={name}
      aspects={CITED_FACTS.segment}
      citations={[]}
      evidence={evidence}
      recent={recentEvidence}
      recordings={citableRecordings(recordings, doc.recordings)}
      pending={pending}
      onAdd={onAdd}
      onEdit={noop}
      onRemove={noop}
    />
  );
}
