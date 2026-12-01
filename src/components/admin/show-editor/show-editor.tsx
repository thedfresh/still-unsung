"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { BillSection } from "./bill-section";
import { DraftBar } from "./draft-bar";
import { EditorProvider } from "./editor-context";
import { LegacyPanel } from "./legacy-panel";
import { NotesSection } from "./notes-section";
import { ReviewPanel } from "./review-panel";
import { SetsSection } from "./sets-section";
import { ShowFieldsForm } from "./show-fields-form";
import { useShowDraft } from "./use-show-draft";

function DraftEditor({ show, recent }: { show: ShowEditData; recent: RecentEvidence[] }) {
  const draft = useShowDraft(show);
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
  return (
    <EditorProvider value={{ doc: draft.doc, update: draft.update, marks: draft.marks, setTypes: show.setTypes, incompleteReasons: show.incompleteReasons, pending: draft.busy, fail: draft.fail, focus }}>
      <div className="flex flex-col gap-6">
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
        <div className={show.legacy ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start" : undefined}>
          <SetsSection />
          {show.legacy ? <LegacyPanel parts={show.legacy} /> : null}
        </div>
        <NotesSection />
        <div className="sticky bottom-0 z-10 flex flex-col gap-2 bg-paper text-ink">
          <SaveProblems messages={draft.problems} conflicts={draft.conflicts} />
          {draft.reviewing && count > 0 ? (
            <ReviewPanel
              changes={draft.changes}
              ticked={draft.ticked}
              onToggle={draft.toggle}
              onSave={() => draft.save(draft.ticked)}
              onBack={draft.closeReview}
              pending={draft.busy}
            />
          ) : null}
          <DraftBar
            count={count}
            choice={draft.choice}
            onChoice={draft.setChoice}
            recent={recent}
            pending={draft.busy}
            reviewing={draft.reviewing && count > 0}
            onDiscard={draft.discard}
            onSaveOne={() => draft.save(draft.ticked)}
            onReview={draft.openReview}
          />
        </div>
      </div>
    </EditorProvider>
  );
}

const subscribe = () => () => {};

/**
 * The show editor. Every part writes into one draft that the page holds, and the browser keeps
 * it. Nothing saves on each action. The bar saves a draft of one change; "Review and save" lists
 * every change with a tick and saves the ticked ones as one changeset through the shared admin
 * save. The draft lives in the browser, so the editor starts after the page loads.
 */
export function ShowEditor({ show, recent }: { show: ShowEditData; recent: RecentEvidence[] }) {
  const inBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  return inBrowser ? <DraftEditor show={show} recent={recent} /> : <p>Loading the editor…</p>;
}
