"use client";

import { useMemo, useRef, useState } from "react";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { BillSection } from "./bill-section";
import { DraftBar } from "./draft-bar";
import { EditorProvider } from "./editor-context";
import { LegacyPanel } from "./legacy-panel";
import { LineupSection } from "./lineup-section";
import { ShowPanel } from "./show-panel";
import { ReviewPanel } from "./review-panel";
import { SetsSection } from "./sets-section";
import { ShowFieldsForm } from "./show-fields-form";
import { ShowHeader } from "./show-header";
import { useShowDraft } from "./use-show-draft";

/**
 * The show editor. Every part writes into one draft that the page holds, and the server keeps it
 * (architecture 3.8), so a draft started on one device opens on another. Nothing saves on each
 * action. The bar saves a draft of one change; "Review and save" lists every change with a tick
 * and shows the server's preview of the ticked ones, which Save applies as one changeset.
 */
export function ShowEditor({ show, recent, kept }: { show: ShowEditData; recent: RecentEvidence[]; kept: unknown }) {
  const draft = useShowDraft(show, kept);
  const wanted = useRef<string | null>(null);
  const [focus] = useState(() => ({
    request: (key: string | null) => {
      wanted.current = key;
    },
    take: (key: string) => {
      const mine = wanted.current === key;
      if (mine) wanted.current = null;
      return mine;
    },
  }));
  const count = draft.changes.length;
  // A save reads the show again, so the recent changes follow it.
  const panelFacts = useMemo(() => Object.fromEntries(Object.entries(show.panels).map(([key, panel]) => [key, panel.facts])), [show.panels]);
  return (
    <EditorProvider value={{ doc: draft.doc, update: draft.update, marks: draft.marks, setTypes: show.setTypes, showTypes: show.showTypes, hunter: show.hunter, incompleteReasons: show.incompleteReasons, lineupBands: show.lineupBands, instruments: show.instruments, panelFacts, referenceKinds: show.referenceKinds, evidence: draft.choice, recentEvidence: recent, leave: draft.keep, unsaved: count > 0, pending: draft.busy, fail: draft.fail, focus }}>
      <div className="flex flex-col gap-6">
        <ShowHeader show={show} count={count} onLeave={draft.keep} />
        {draft.restored && count > 0 ? (
          <Message tone="info">
            <p>
              A draft from an earlier visit is open. It has {count} unsaved {count === 1 ? "change" : "changes"}. Nothing is saved until you save it.
            </p>
            {draft.staleNote ? <p>The stored show is newer: {draft.staleNote}. A save of a changed record will show a conflict.</p> : null}
            <button type="button" disabled={draft.busy} className={`${BUTTON_CLASS.secondary} self-start`} onClick={draft.discard}>
              Discard the draft
            </button>
          </Message>
        ) : null}
        <ShowFieldsForm />
        <BillSection />
        <LineupSection />
        {show.legacy ? <LegacyPanel parts={show.legacy} /> : null}
        <SetsSection />
        <section aria-labelledby="show-panel" className="flex flex-col gap-3">
          <h2 id="show-panel" className="text-xl font-semibold">
            Notes, mentions and changes of the show
          </h2>
          <ShowPanel recordKey="show" name="the show" />
        </section>
        <div className="sticky bottom-0 z-10 flex flex-col gap-2 bg-paper text-ink">
          {draft.draftProblem ? <Message tone="error">{draft.draftProblem}</Message> : null}
          <SaveProblems messages={draft.problems} conflicts={draft.conflicts} />
          {draft.reviewing && count > 0 ? (
            <ReviewPanel changes={draft.changes} ticked={draft.ticked} onToggle={draft.toggle} review={draft.review} onSave={draft.saveReviewed} onBack={draft.closeReview} />
          ) : null}
          <DraftBar
            count={count}
            choice={draft.choice}
            onChoice={draft.setChoice}
            recent={recent}
            pending={draft.busy}
            reviewing={draft.reviewing && count > 0}
            onDiscard={draft.discard}
            onSaveOne={draft.saveOne}
            onReview={draft.openReview}
          />
        </div>
      </div>
    </EditorProvider>
  );
}
