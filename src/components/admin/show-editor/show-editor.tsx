"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { SaveBar } from "@/components/admin/save-bar";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowProposal } from "@/lib/data/changes/pending";
import type { IndexSteps } from "@/lib/data/index-steps";
import { proposalMarks, type ProposalMarks } from "@/lib/shows/proposal-marks";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { CITED_FACTS } from "@/lib/citations/cite";
import { BillSection } from "./bill-section";
import { RecordCite } from "./cite";
import { EditorProvider, useEditor, type EditorApi } from "./editor-context";
import { summaryWords } from "@/lib/data/wording/record-groups";
import { RowToolsProvider } from "./row-tools";
import { SegmentPanel } from "./segment-panel";
import { HistoryDrawer } from "./history-drawer";
import { HistoryPanel, type HistoryRecord } from "./history-panel";
import { LegacyPanel } from "./legacy-panel";
import { LineupSection } from "./lineup-section";
import { RecordingsSection } from "./recordings-section";
import { ShowDelete } from "./show-delete";
import { ShowPanelGroup } from "./show-panel";
import { GroupDraft, RecordGroup, useGroupDraft } from "@/components/admin/show-editor/record-group";
import { SetsSection } from "./sets-section";
import { ShowFieldsForm } from "./show-fields-form";
import { ShowReference } from "./show-header";
import { ProposalDrawer } from "./proposal-drawer";
import { COLUMNS_CLASS, drawerProblems, ShowHeader, type ProposalNotice } from "./record-header";
import { useShowDraft } from "./use-show-draft";
import labelsLeft from "./labels-left.module.css";

/** Each column scrolls on its own from 900 px of pane, so the setlist never scrolls the segment panel away. It is positioned, so an absolute child (the segue `>`, hidden text) cannot escape its clip and grow the window. */
const COLUMN = "flex min-w-0 flex-col gap-6 @split:relative @split:min-h-0 @split:overflow-x-hidden @split:overflow-y-auto @split:px-1 @split:py-3";

/**
 * The History drawer (HSA-517): closed, it is hidden; open, it lies over the segment panel on the right,
 * 360 px wide, under the header. Under 900 px of pane it comes last in the stack.
 */
const historyClass = (open: boolean) =>
  // Not COLUMN: its `relative` would win over `absolute` and put the drawer in the grid.
  open
    ? "flex min-w-0 flex-col gap-6 bg-paper @split:absolute @split:inset-y-0 @split:right-0 @split:z-20 @split:w-[22.5rem] @split:overflow-x-hidden @split:overflow-y-auto @split:border-l-2 @split:border-ink @split:px-3 @split:py-3 @split:shadow-raised"
    : "hidden";

/** The History drawer's state (HSA-357): a "Changes to this …" link opens it on one record. */
function useHistory(toggle: (open: boolean) => void) {
  const [historyRecord, setHistoryRecord] = useState<HistoryRecord | null>(null);
  const openHistory = useCallback(
    (record: HistoryRecord | null) => {
      setHistoryRecord(record);
      toggle(true);
    },
    [toggle],
  );
  return { historyRecord, setHistoryRecord, openHistory };
}

/** The read-only groups of the show's facts (HSA-517): the old site's entry and the facts kept elsewhere, opened on demand. */
function KeptElsewhere({ legacy, stored }: { legacy: ShowEditData["legacy"]; stored: ReactNode }) {
  return (
    <>
      <LegacyPanel parts={legacy} />
      <RecordGroup id="stored-facts" title="Facts kept elsewhere" summary="The show as stored, read-only, with where each part came from">
        {stored}
      </RecordGroup>
    </>
  );
}

/**
 * "The show" (HSA-503): the show's own facts as one group above the setlist, closed by default, so
 * the setlist and the segment panel have the screen. Inside, the facts keep their own groups; the
 * date, place and band start open.
 */
function TheShowGroup({ children }: { children: ReactNode }) {
  const { doc } = useEditor();
  const { placeLabel, bandLabel, fields } = doc.show;
  return (
    <RecordGroup id="the-show" title="The show" summary={summaryWords([placeLabel, bandLabel, fields.billedAs])} changes={["show", "bill", "lineup", "recordings", "panels.show"]}>
      {children}
    </RecordGroup>
  );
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
  const count = draft.count;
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
const NO_STEPS: IndexSteps = { previous: null, next: null };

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
 * The layout follows the width of the editor's pane (HSA-451). From 900 px (tablet landscape,
 * HSA-362): the show's header, then two columns (HSA-503): the setlist, with the show's facts as one
 * group above it, and the segment panel of the selected row. The old site's entry and the stored
 * facts are groups of the facts; History opens from the ⋯ menu in a drawer over the panel.
 * Narrower: one column.
 */
export function ShowEditor({ show, steps = NO_STEPS, recent, kept, stored, proposals = [] }: { show: ShowEditData; steps?: IndexSteps; recent: RecentEvidence[]; kept: unknown; stored: ReactNode; proposals?: ShowProposal[] }) {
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
  const count = draft.count;
  // The History drawer (HSA-517). Open, the focus goes to its first control; closed, back to the Show ⋯ menu.
  const [historyOpen, setHistoryOpen] = useState(false);
  const [madeNew] = useState<EditorApi["madeNew"]>(() => ({ people: [], sources: [] }));
  const historyBox = useRef<HTMLElement>(null);
  const problemsDrawer = useRef<HTMLDivElement>(null);
  const showMenuButton = useRef<HTMLButtonElement>(null);
  const toggleHistory = useCallback((open: boolean) => {
    setHistoryOpen(open);
    requestAnimationFrame(() => {
      if (open) historyBox.current?.querySelector<HTMLElement>("select, button")?.focus();
      else showMenuButton.current?.focus();
    });
  }, []);
  const router = useRouter();
  const { historyRecord, setHistoryRecord, openHistory } = useHistory(toggleHistory);
  // The Show ⋯ menu (HSA-355): "Cite the whole show…" opens the show's cite form at the top of the
  // left column; "Changes to this show" opens History on the show. Closed, the focus goes back to the menu.
  const [citingShow, setCitingShow] = useState(false);
  // "Delete this show…" (HSA-393) opens the delete review at the top of the left column.
  const [deletingShow, setDeletingShow] = useState(false);
  const showMenu = {
    onCite: () => setCitingShow(true),
    onHistory: () => openHistory(null),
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
  // A closed group of the show's facts compares its part of the draft with the show as read (HSA-517).
  const groupDraft = useGroupDraft(draft.base, draft.doc);
  return (
    <EditorProvider value={{ doc: draft.doc, showSlug: show.slug, recordings: show.recordings, recordingTypes: show.recordingTypes, linkSystems: show.linkSystems, workPassageRows: show.workPassageRows ?? [], update: draft.update, marks: draft.marks, onlyMoved: draft.onlyMoved, proposed: proposal.marks, setTypes: show.setTypes, showTypes: show.showTypes, eventKinds: show.eventKinds, hunter: show.hunter, incompleteReasons: show.incompleteReasons, lineupBands: show.lineupBands, instruments: show.instruments, panelFacts, openHistory, referenceKinds: show.referenceKinds, evidence: draft.choice, recentEvidence: recent, leave: draft.keep, unsaved: count > 0, pending: draft.busy, madeNew, fail: draft.fail, focus }}>
      {/* The pane's own width, not the window's, sets the columns (HSA-451). The inner box scrolls when the pane is short and the columns stack. Its foot keeps room for the save bar: 64 px beside the columns, more when the bar wraps on a phone. */}
      <div className="show-editor @container flex flex-col split:min-h-0 split:flex-1">
        <div className={`flex flex-col gap-3 split:min-h-0 split:flex-1 split:overflow-y-auto @split:gap-0 @split:overflow-visible pb-40 @split:pb-16`}>
          <ShowHeader show={show} steps={steps} showMenu={showMenu} draft={draft} proposal={proposal.notice} drawerRef={problemsDrawer} />
          <RowToolsProvider>
          <div className={COLUMNS_CLASS}>
            <div className={COLUMN} data-column="setlist">
              <KeptNote draft={draft} count={count} />
              {deletingShow ? <ShowDelete showId={show.id} onClose={closeShowDelete} /> : null}
              {citingShow ? <RecordCite recordKey="show" name="the show" aspects={CITED_FACTS.show} onClose={closeShowCite} /> : null}
              {/* The show's own facts: one group above the setlist, closed by default (HSA-503). Its 96 px label column and 100 px "how sure" keep a value and its how sure on one line. */}
              <div className={`${labelsLeft.grid} flex flex-col @split:[--how-sure:6.25rem] @split:[--line-label:6rem]`} data-column="facts">
                <GroupDraft value={groupDraft}>
                  <TheShowGroup>
                    <ShowFieldsForm />
                    <BillSection />
                    <LineupSection />
                    <RecordingsSection />
                    <ShowPanelGroup />
                    <KeptElsewhere legacy={show.legacy} stored={stored} />
                    {/* The reference for an agent closes the group, so the show's facts come first (HSA-361). */}
                    <ShowReference show={show} count={count} />
                  </TheShowGroup>
                </GroupDraft>
              </div>
              <SetsSection />
            </div>
            <div className={COLUMN} data-column="panel">
              <SegmentPanel steps={steps} onLeave={draft.keep} />
            </div>
            <HistoryDrawer open={historyOpen} onClose={() => toggleHistory(false)} boxRef={historyBox} className={historyClass(historyOpen)}>
              <HistoryPanel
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
            </HistoryDrawer>
          </div>
          </RowToolsProvider>
        </div>
      </div>
      {/* Outside the sized pane: a sized pane holds its fixed children, and the bar is fixed to the window. */}
      <DraftSaveBar draft={draft} recent={recent} drawerRef={problemsDrawer} />
    </EditorProvider>
  );
}
