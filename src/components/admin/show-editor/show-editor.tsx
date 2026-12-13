"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { AdminHeaderControls } from "@/components/admin/admin-frame-context";
import { SaveBar } from "@/components/admin/save-bar";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowProposal } from "@/lib/data/changes/pending";
import { proposalMarks, type ProposalMarks } from "@/lib/shows/proposal-marks";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { CITED_FACTS } from "@/lib/citations/cite";
import { BillSection } from "./bill-section";
import { RecordCite } from "./cite";
import { EditorProvider, type EditorApi } from "./editor-context";
import { EditorRail, RAIL_ID, type RailTab } from "./editor-rail";
import { HistoryRail, type HistoryRecord } from "./history-rail";
import { LineupSection } from "./lineup-section";
import { RecordingsSection } from "./recordings-section";
import { ShowDelete } from "./show-delete";
import { ShowPanel } from "./show-panel";
import { SetsSection } from "./sets-section";
import { ShowFieldsForm } from "./show-fields-form";
import { ShowNeighbours, ShowReference } from "./show-header";
import { ProposalDrawer } from "./proposal-drawer";
import { COLUMNS_CLASS, drawerProblems, RecordHeader, type ProposalNotice } from "./record-header";
import { useShowDraft } from "./use-show-draft";

/** Each column scrolls on its own from 900 px of pane, so the setlist never scrolls the show's facts away. It is positioned, so an absolute child (the insert "+", hidden text) cannot escape its clip and grow the window. */
const COLUMN = "flex min-w-0 flex-col gap-6 @split:relative @split:min-h-0 @split:overflow-x-hidden @split:overflow-y-auto @split:px-1 @split:py-3";

/**
 * The rail's column. From 900 px of pane to the width of three columns it is a drawer of 360 px
 * (HSA-362): closed, it is hidden; open, it lies over the setlist on the right, under the header.
 * At three columns it is the third column, and under 900 px it comes last in the stack.
 */
const railClass = (open: boolean) =>
  `${COLUMN} bg-paper ${open ? "@split:@max-editor:absolute @split:@max-editor:inset-y-0 @split:@max-editor:right-0 @split:@max-editor:z-20 @split:@max-editor:w-[22.5rem] @split:@max-editor:border-l-2 @split:@max-editor:border-ink @split:@max-editor:px-3 @split:@max-editor:shadow-raised" : "@split:@max-editor:hidden"}`;

/** The rail's open tab, and its History tab (HSA-357): a "Changes to this …" link opens it on one record. */
function useRailTabs(toggleRail: (open: boolean) => void) {
  const [railTab, setRailTab] = useState<RailTab>("old");
  const [historyRecord, setHistoryRecord] = useState<HistoryRecord | null>(null);
  const openHistory = useCallback(
    (record: HistoryRecord | null) => {
      setHistoryRecord(record);
      setRailTab("history");
      toggleRail(true);
    },
    [toggleRail],
  );
  return { railTab, setRailTab, historyRecord, setHistoryRecord, openHistory };
}

/** The note on a draft that an earlier visit left: how many changes it holds, and its Discard button. */
function KeptNote({ draft, count }: { draft: ReturnType<typeof useShowDraft>; count: number }) {
  if (!draft.restored || count === 0) return null;
  return (
    <Message tone="info">
      <p>
        A draft from an earlier visit is open. It has {count} unsaved {count === 1 ? "change" : "changes"}. Nothing is saved until you save it.
      </p>
      {draft.staleNote ? <p>The stored show is newer: {draft.staleNote}. A save of a changed record will show a conflict.</p> : null}
      <button type="button" disabled={draft.busy} className={`${BUTTON_CLASS.secondary} self-start`} onClick={draft.discard}>
        Discard the draft
      </button>
    </Message>
  );
}

/** The draft's count, evidence, Discard and Review and save, in the frame's save bar (HSA-451). */
function DraftSaveBar({ draft, recent, drawerRef }: { draft: ReturnType<typeof useShowDraft>; recent: RecentEvidence[]; drawerRef: RefObject<HTMLDivElement | null> }) {
  const count = draft.changes.length;
  const { problems, conflicts } = drawerProblems(draft);
  const problemCount = problems.length + conflicts.length + (draft.draftProblem ? 1 : 0);
  // The problems open in the header's drawer, which scrolls away from the bar: the bar says so and leads there.
  const showProblems = () => {
    drawerRef.current?.scrollIntoView({ block: "start" });
    drawerRef.current?.focus({ preventScroll: true });
  };
  return (
    <SaveBar
      count={count}
      problemCount={problemCount}
      onShowProblems={showProblems}
      choice={draft.choice}
      onChoice={draft.setChoice}
      recent={recent}
      pending={draft.busy}
      reviewing={draft.reviewing && count > 0}
      onDiscard={draft.discard}
      onSaveOne={draft.saveOne}
      onReview={draft.openReview}
    />
  );
}

const NO_MARKS: ProposalMarks = { marks: new Map(), rows: new Map() };

/**
 * HSA-232: the agent's open proposals on this show. The notice opens the drawer; while it is
 * open, the editor marks what the shown proposal writes. A good apply starts the draft again
 * from the show the page reads next, as an undo does.
 */
function useProposal(showId: number, proposals: ShowProposal[], draft: ReturnType<typeof useShowDraft>) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const shown = open ? proposals[Math.min(index, proposals.length - 1)] : undefined;
  const marks = useMemo(() => (shown ? proposalMarks(draft.doc, shown.records) : NO_MARKS), [shown, draft.doc]);
  const notice: ProposalNotice = {
    proposals,
    open,
    onToggle: () => setOpen(!open),
    drawer: (
      <ProposalDrawer
        showId={showId}
        proposals={proposals}
        index={index}
        onIndex={setIndex}
        unsaved={draft.changes.length > 0}
        // The save already reads the page again.
        onApplied={draft.afterUndo}
        // HSA-395: the draft takes the proposal as its own edits; the drawer then discards it.
        onCopy={draft.prepareCopy}
        conflicts={draft.proposalConflicts.length > 0}
        onClose={() => setOpen(false)}
      />
    ),
  };
  return { notice, marks };
}

/**
 * The show editor. Every part writes into one draft that the page holds, and the server keeps it,
 * so a draft started on one device opens on another. Nothing saves on each
 * action. The save bar saves a draft of one change; "Review and save" lists every change with a
 * tick and shows the server's preview of the ticked ones, which Save applies as one changeset.
 *
 * The layout follows the width of the editor's pane (HSA-451). From 1236 px (HSA-349): the show's
 * header, then three columns. The show's facts are on the left, the setlist in the centre, the old
 * site and the public page on the right. From 900 px (tablet landscape, HSA-362): two columns, and
 * the right rail is a drawer that a button in the header opens. Narrower: one column, in that order.
 */
export function ShowEditor({ show, recent, kept, stored, proposals = [] }: { show: ShowEditData; recent: RecentEvidence[]; kept: unknown; stored: ReactNode; proposals?: ShowProposal[] }) {
  const draft = useShowDraft(show, kept);
  const proposal = useProposal(show.id, proposals, draft);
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
  // The rail's drawer (a pane from 900 px to the width of three columns). Open, the focus goes to its tab; closed, back to its button.
  const [railOpen, setRailOpen] = useState(false);
  const [madeNew] = useState<EditorApi["madeNew"]>(() => ({ people: [], sources: [] }));
  const railButton = useRef<HTMLButtonElement>(null);
  const railBox = useRef<HTMLElement>(null);
  const problemsDrawer = useRef<HTMLDivElement>(null);
  const toggleRail = useCallback((open: boolean) => {
    setRailOpen(open);
    requestAnimationFrame(() => {
      if (open) railBox.current?.querySelector<HTMLElement>("[role=tab][aria-selected=true]")?.focus();
      else railButton.current?.focus();
    });
  }, []);
  const router = useRouter();
  const { railTab, setRailTab, historyRecord, setHistoryRecord, openHistory } = useRailTabs(toggleRail);
  // The Show ⋯ menu (HSA-355): "Cite the whole show…" opens the show's cite form at the top of the
  // left column; "Changes to this show" opens the History tab on the show. Closed, the focus goes back to the menu.
  const [citingShow, setCitingShow] = useState(false);
  // "Delete this show…" (HSA-393) opens the delete review at the top of the left column.
  const [deletingShow, setDeletingShow] = useState(false);
  const showMenuButton = useRef<HTMLButtonElement>(null);
  const showMenu = {
    onCite: () => setCitingShow(true),
    onChanges: () => openHistory({ id: show.id, name: "the show" }),
    onDelete: () => setDeletingShow(true),
    buttonRef: showMenuButton,
  };
  // Closed, the cite form and the delete review give the focus back to the Show ⋯ menu.
  const closing = (close: (open: boolean) => void) => () => {
    close(false);
    showMenuButton.current?.focus();
  };
  const closeShowCite = closing(setCitingShow);
  const closeShowDelete = closing(setDeletingShow);
  // A save reads the show again, so the outside links follow it.
  const panelFacts = useMemo(() => Object.fromEntries(Object.entries(show.panels).map(([key, panel]) => [key, panel.facts])), [show.panels]);
  return (
    <EditorProvider value={{ doc: draft.doc, showSlug: show.slug, recordings: show.recordings, recordingTypes: show.recordingTypes, linkSystems: show.linkSystems, workPassageRows: show.workPassageRows ?? [], update: draft.update, marks: draft.marks, proposed: proposal.marks, setTypes: show.setTypes, showTypes: show.showTypes, eventKinds: show.eventKinds, hunter: show.hunter, incompleteReasons: show.incompleteReasons, lineupBands: show.lineupBands, instruments: show.instruments, panelFacts, openHistory, referenceKinds: show.referenceKinds, evidence: draft.choice, recentEvidence: recent, leave: draft.keep, unsaved: count > 0, pending: draft.busy, madeNew, fail: draft.fail, focus }}>
      {/* The pane's own width, not the window's, sets the columns (HSA-451). The inner box scrolls when the pane is short and the columns stack. Its foot keeps room for the save bar: 64 px beside the columns, more when the bar wraps on a phone. */}
      <div className="show-editor @container flex flex-col split:min-h-0 split:flex-1">
        {/* The previous and next links and the public page are in the frame's header line. */}
        <AdminHeaderControls>
          <ShowNeighbours show={show} onLeave={draft.keep} />
        </AdminHeaderControls>
        <div className={`flex flex-col gap-3 split:min-h-0 split:flex-1 split:overflow-y-auto @split:gap-0 @split:overflow-visible pb-40 @split:pb-16`}>
          <RecordHeader show={show} showMenu={showMenu} draft={draft} rail={{ open: railOpen, onToggle: () => toggleRail(!railOpen) }} railButton={railButton} proposal={proposal.notice} drawerRef={problemsDrawer} />
          <div className={COLUMNS_CLASS}>
            {/* The 280 or 300 px column has a 96 px label column and a 100 px "how sure", so a value and its how sure share a line. */}
            <div className={`${COLUMN} editor-form-grid @split:[--how-sure:6.25rem] @split:[--line-label:6rem]`} data-column="facts">
              <KeptNote draft={draft} count={count} />
              {deletingShow ? <ShowDelete showId={show.id} onClose={closeShowDelete} /> : null}
              {citingShow ? <RecordCite recordKey="show" name="the show" aspects={CITED_FACTS.show} onClose={closeShowCite} /> : null}
              <ShowFieldsForm />
              <BillSection />
              <LineupSection />
              <RecordingsSection />
              <section aria-labelledby="show-panel" className="flex flex-col gap-3">
                <h2 id="show-panel" className="text-xl font-semibold">
                  Notes, mentions and changes of the show
                </h2>
                <ShowPanel recordKey="show" name="the show" changesLabel="Changes to this show" />
              </section>
              {/* The reference for an agent and the draft's note close the column, so the show's facts come first (HSA-361). */}
              <ShowReference show={show} count={count} />
            </div>
            <div className={COLUMN} data-column="setlist">
              <SetsSection />
            </div>
            <section
              ref={railBox}
              id={RAIL_ID}
              aria-label="Beside the show"
              className={railClass(railOpen)}
              data-column="rail"
              onKeyDown={(event) => {
                if (event.key === "Escape" && railOpen) {
                  event.preventDefault();
                  toggleRail(false);
                }
              }}
            >
              <EditorRail
                tab={railTab}
                onTab={setRailTab}
                history={
                  <HistoryRail
                    showId={show.id}
                    record={historyRecord}
                    onClearRecord={() => setHistoryRecord(null)}
                    stamp={show}
                    unsaved={count > 0}
                    onUndone={() => {
                      draft.afterUndo();
                      router.refresh();
                    }}
                  />
                }
                legacy={show.legacy}
                publicHref={show.publicHref}
                stored={stored}
                onClose={railOpen ? () => toggleRail(false) : null}
              />
            </section>
          </div>
        </div>
      </div>
      {/* Outside the sized pane: a sized pane holds its fixed children, and the bar is fixed to the window. */}
      <DraftSaveBar draft={draft} recent={recent} drawerRef={problemsDrawer} />
    </EditorProvider>
  );
}
