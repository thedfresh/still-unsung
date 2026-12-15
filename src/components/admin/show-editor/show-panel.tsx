"use client";

import { findNotesAction } from "@/app/admin/picker-action";
import { RecordPanel } from "@/components/admin/record-panel/record-panel";
import type { ReactNode } from "react";
import { Card } from "@/components/admin/ui/record-shell";
import { citationCount, citationLine, factOf } from "@/lib/citations/cite";
import { mentionPanelKey, withPanel } from "@/lib/shows/draft-panels";
import type { LegacyPart } from "@/lib/shows/legacy-view";
import { Cite } from "./cite";
import { useEditor, useNewPerson } from "./editor-context";
import { LegacyPanel } from "./legacy-panel";
import { ShowPageText, ShowPublicChoice } from "./show-fields-form";

/**
 * "Page text and notes" (HSA-533), a card of "About this show": who sees the show ("Public ▾" in
 * the strip, HSA-555), its page text, then its notes, mentions, outside IDs and the link to its changes.
 */
export function PageTextCard() {
  return (
    <Card id="show-panel" title="Page text and notes" kind="notes" wide note={<ShowPublicChoice />}>
      <ShowPageText />
      <ShowPanel recordKey="show" name="the show" changesLabel="Changes to this show" />
    </Card>
  );
}

/**
 * "Sources · N" (HSA-533), the last card of "About this show": the citations of the show record,
 * by source and fact, and the mark that cites the show as a whole. Each part of the show (a set,
 * a row, a bill entry) lists its own. The old site's data and the facts kept elsewhere follow,
 * read-only.
 */
export function SourcesCard({ legacy, stored }: { legacy: LegacyPart[] | null; stored: ReactNode }) {
  const { doc } = useEditor();
  return (
    <Card id="show-sources" title={`Sources · ${citationCount(doc.panels.show?.citations)}`} kind="sources" wide>
      <Citations recordKey="show" name="the show" />
      <LegacyPanel parts={legacy} />
      <section aria-labelledby="stored-facts" className="flex flex-col gap-2">
        <h3 id="stored-facts" className="font-semibold">
          Facts kept elsewhere
        </h3>
        {stored}
      </section>
    </Card>
  );
}

/**
 * The citations of one record of the show (the show, a row), by source and fact, after the mark
 * that cites the record as a whole: the body of a "Sources" card.
 */
export function Citations({ recordKey, name }: { recordKey: string; name: string }) {
  const { doc } = useEditor();
  const citations = (doc.panels[recordKey]?.citations ?? []).filter((citation) => !citation.removed);
  return (
    <>
      <p className="flex flex-wrap items-center gap-2">
        <span>Sources of {name} as a whole</span>
        <Cite recordKey={recordKey} name={name} aspect={null} />
      </p>
      {citations.length === 0 ? (
        <p className="text-small text-muted">Nothing cited for {name} yet. Each fact&apos;s cite mark adds a source.</p>
      ) : (
        <ul aria-label={`Citations of ${name}`} className="flex flex-col gap-1">
          {citations.map((citation) => (
            <li key={citation.key}>
              {citationLine(citation)} <span className="text-muted">· {factOf(citation.aspect, name)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * The record panel of the show, a set, a segment or an entry, by the record's key in the draft.
 * A stored mention's cite mark cites the mention's own record (its panel `ref-<id>`, HSA-358), and
 * "Attach a note from elsewhere" searches the stored notes. `changesLabel` ("Changes to this set")
 * opens the History tab filtered to the record (HSA-357).
 */
export function ShowPanel({ recordKey, name, changesLabel }: { recordKey: string; name: string; changesLabel: string }) {
  const { doc, update, marks, pending, panelFacts, referenceKinds, openHistory, linkSystems } = useEditor();
  const newPerson = useNewPerson();
  const panel = doc.panels[recordKey];
  return (
    <RecordPanel
      name={name}
      changesLabel={changesLabel}
      onChanges={() => openHistory(panel ? { id: panel.entityId, name } : null)}
      panel={panel}
      facts={panelFacts[recordKey]}
      referenceKinds={referenceKinds}
      // The record's outside IDs are edited in the draft (HSA-360).
      linkSystems={linkSystems}
      marks={marks}
      pending={pending}
      update={(change) => update((d) => withPanel(d, recordKey, change))}
      // A mention's "Said by" can be a new person: the show draft saves it first (HSA-513).
      makePerson={newPerson}
      mentionCite={(mention, title) => (doc.panels[mentionPanelKey(mention)] ? <Cite recordKey={mentionPanelKey(mention)} name={title} aspect={null} /> : null)}
      findNotes={async (q) => {
        const result = await findNotesAction({ q, showId: doc.showId });
        return result.ok ? result.data : result.error.message;
      }}
    />
  );
}
