"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { BillSection } from "./bill-section";
import { EditorProvider } from "./editor-context";
import { EditorRail } from "./editor-rail";
import { LineupSection } from "./lineup-section";
import { ShowPanel } from "./show-panel";
import { SetsSection } from "./sets-section";
import { ShowFieldsForm } from "./show-fields-form";
import { ShowReference } from "./show-header";
import { COLUMNS_CLASS, TopBar } from "./top-bar";
import { useShowDraft } from "./use-show-draft";

/** Each column scrolls on its own on a wide screen, so the setlist never scrolls the show's facts away. It is positioned, so an absolute child (the insert "+", hidden text) cannot escape its clip and grow the window. */
const COLUMN = "flex min-w-0 flex-col gap-6 xl:relative xl:min-h-0 xl:overflow-x-hidden xl:overflow-y-auto xl:px-1 xl:py-3";

/**
 * The show editor. Every part writes into one draft that the page holds, and the server keeps it
 * (architecture 3.8), so a draft started on one device opens on another. Nothing saves on each
 * action. The top bar saves a draft of one change; "Review and save" lists every change with a
 * tick and shows the server's preview of the ticked ones, which Save applies as one changeset.
 *
 * On a screen 1280 px wide or more (HSA-349): the top bar, then three columns. The show's facts
 * are on the left, the setlist in the centre, the old site and the public page on the right.
 * Narrower screens stack them in that order.
 */
export function ShowEditor({ show, recent, kept, stored }: { show: ShowEditData; recent: RecentEvidence[]; kept: unknown; stored: ReactNode }) {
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
    <EditorProvider value={{ doc: draft.doc, update: draft.update, marks: draft.marks, setTypes: show.setTypes, showTypes: show.showTypes, eventKinds: show.eventKinds, hunter: show.hunter, incompleteReasons: show.incompleteReasons, lineupBands: show.lineupBands, instruments: show.instruments, panelFacts, referenceKinds: show.referenceKinds, evidence: draft.choice, recentEvidence: recent, leave: draft.keep, unsaved: count > 0, pending: draft.busy, fail: draft.fail, focus }}>
      <div className="show-editor flex flex-col gap-3 xl:min-h-0 xl:flex-1 xl:gap-0">
        <TopBar show={show} draft={draft} recent={recent} />
        <div className={COLUMNS_CLASS}>
          {/* The 300 px column has a 96 px label column and a 100 px "how sure", so a value and its how sure share a line. */}
          <div className={`${COLUMN} editor-form-grid xl:[--how-sure:6.25rem] xl:[--line-label:6rem]`} data-column="facts">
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
            <section aria-labelledby="show-panel" className="flex flex-col gap-3">
              <h2 id="show-panel" className="text-xl font-semibold">
                Notes, mentions and changes of the show
              </h2>
              <ShowPanel recordKey="show" name="the show" />
            </section>
            {/* The reference for an agent and the draft's note close the column, so the show's facts come first (HSA-361). */}
            <ShowReference show={show} count={count} />
          </div>
          <div className={COLUMN} data-column="setlist">
            <SetsSection />
          </div>
          <div className={COLUMN}>
            <EditorRail legacy={show.legacy} publicHref={show.publicHref} stored={stored} />
          </div>
        </div>
      </div>
    </EditorProvider>
  );
}
