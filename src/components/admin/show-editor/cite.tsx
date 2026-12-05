"use client";

import { CiteForm, type CiteProps } from "@/components/admin/citations/cite-form";
import { CiteMark } from "@/components/admin/citations/cite-mark";
import { addCitation, CITED_FACTS, removeCitation } from "@/lib/citations/cite";
import { withPanel } from "@/lib/shows/draft-panels";
import { useEditor } from "./editor-context";

/** The cite form's ties to the draft, for one record of the show by its key (`show`, `set-<id>`, `seg-<id>`). */
function useCite(recordKey: string, name: string): Omit<CiteProps, "aspects"> {
  const { doc, update, pending, evidence, recentEvidence } = useEditor();
  return {
    name,
    citations: doc.panels[recordKey]?.citations,
    evidence,
    recent: recentEvidence,
    pending,
    onAdd: (aspect, by, place, note) => update((d) => withPanel(d, recordKey, (p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, by, place, note) }))),
    onRemove: (key, removed) => update((d) => withPanel(d, recordKey, (p) => ({ ...p, citations: removeCitation(p.citations, key, removed) }))),
  };
}

/** The cite mark of one fact of a record of the show. */
export function Cite({ recordKey, name, aspect, context, inline }: { recordKey: string; name: string; aspect: string; context?: string; inline?: boolean }) {
  return <CiteMark {...useCite(recordKey, name)} aspect={aspect} context={context} inline={inline} />;
}

/** "Cite" from a row's menu: the cite form of the row, with each of the row's facts to choose from. */
export function RowCite({ recordKey, name, onClose }: { recordKey: string; name: string; onClose: () => void }) {
  const props = useCite(recordKey, name);
  return (
    <section aria-label={`Citations of ${name}`} className="flex flex-col gap-3 rounded-card border-2 border-ink bg-paper p-3">
      <CiteForm {...props} aspects={CITED_FACTS.segment} />
      <button type="button" className="self-start underline" onClick={onClose}>
        Close the citations of {name}
      </button>
    </section>
  );
}
