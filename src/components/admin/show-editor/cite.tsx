"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { CiteForm, type CiteProps } from "@/components/admin/citations/cite-form";
import { CiteMark } from "@/components/admin/citations/cite-mark";
import { addCitation, editCitation, removeCitation } from "@/lib/citations/cite";
import { withPanel } from "@/lib/shows/draft-panels";
import { citableRecordings } from "@/lib/shows/draft-recordings";
import { useEditor } from "./editor-context";

/** The cite form's ties to the draft, for one record of the show by its key (`show`, `set-<id>`, `seg-<id>`). */
function useCite(recordKey: string, name: string): Omit<CiteProps, "aspects"> {
  const { doc, update, pending, evidence, recentEvidence, recordings } = useEditor();
  return {
    name,
    citations: doc.panels[recordKey]?.citations,
    evidence,
    recent: recentEvidence,
    recordings: citableRecordings(recordings, doc.recordings),
    pending,
    onAdd: (aspect, values) => update((d) => withPanel(d, recordKey, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, values) }))),
    onEdit: (key, values) => update((d) => withPanel(d, recordKey, (p) => ({ ...p, citations: editCitation(p.citations, key, values) }))),
    onRemove: (key, removed) => update((d) => withPanel(d, recordKey, (p) => ({ ...p, citations: removeCitation(p.citations, key, removed) }))),
  };
}

/** The cite mark of one fact of a record of the show. */
export function Cite({ recordKey, name, aspect, context }: { recordKey: string; name: string; aspect: string | null; context?: string }) {
  return <CiteMark {...useCite(recordKey, name)} aspect={aspect} context={context} />;
}

/**
 * "Cite the whole …" from a ⋯ menu (HSA-355): the cite form of a row, a set or the show, in the
 * flow under its line. It opens on the whole record (the first aspect, null), with the record's
 * other facts to choose from. Opening moves the focus into it; Close and Escape call `onClose`.
 */
export function RecordCite({ recordKey, name, aspects, onClose }: { recordKey: string; name: string; aspects: readonly (string | null)[]; onClose: () => void }) {
  const props = useCite(recordKey, name);
  const section = useRef<HTMLElement>(null);
  useEffect(() => section.current?.focus(), []);
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    event.preventDefault();
    onClose();
  };
  return (
    <section ref={section} tabIndex={-1} onKeyDown={onKey} aria-label={`Citations of ${name}`} className="flex w-full basis-full flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3 text-base font-normal">
      <CiteForm {...props} aspects={aspects} />
      <button type="button" className="self-start underline" onClick={onClose}>
        Close the citations of {name}
      </button>
    </section>
  );
}
