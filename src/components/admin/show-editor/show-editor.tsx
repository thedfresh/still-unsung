"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { BackToIndex } from "@/components/admin/back-to-index";
import { SaveBar } from "@/components/admin/save-bar";
import { LabelsAbove } from "@/components/admin/ui/compact";
import { Message } from "@/components/admin/ui/components";
import { CardGrid, RecordShell } from "@/components/admin/ui/record-shell";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { stepsLabel } from "@/lib/admin-index";
import { editedShowBill } from "@/lib/bills/lines";
import { CITED_FACTS } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowProposal } from "@/lib/data/changes/pending";
import type { IndexSteps } from "@/lib/data/index-steps";
import { shortDate, showCardKind } from "@/lib/data/wording";
import { proposalMarks, type ProposalMarks } from "@/lib/shows/proposal-marks";
import { panelRowKeys } from "@/lib/shows/segment-panel";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { BillSection } from "./bill-section";
import { RecordCite } from "./cite";
import { EditorProvider, useEditor, type EditorApi } from "./editor-context";
import { HistoryDrawer } from "./history-drawer";
import { HistoryPanel, type HistoryRecord } from "./history-panel";
import { LineupSection } from "./lineup-section";
import { ProposalDrawer } from "./proposal-drawer";
import { DRAFT_STAYS, drawerProblems, ProposalButton, ShowNotices, useShowMenu, type ProposalNotice, type ShowMenuActions } from "./record-header";
import { RecordingsSection } from "./recordings-section";
import { RowToolsProvider, useRowTools } from "./row-tools";
import { SegmentPanel } from "./segment-panel";
import { SetsSection } from "./sets-section";
import { ShowDelete } from "./show-delete";
import { WhenAndWhereCard } from "./show-fields-form";
import { ShowReference } from "./show-header";
import { PageTextCard, SourcesCard } from "./show-panel";
import { useShowDraft } from "./use-show-draft";

type Draft = ReturnType<typeof useShowDraft>;

/**
 * The History drawer (HSA-517): closed, it is hidden; open, it lies over the panel's body on the
 * right (HSA-533), under the panel's header, 360 px wide or the whole panel when it is narrower.
 */
const historyClass = (open: boolean) =>
  open
    ? "absolute bottom-0 right-0 top-0 z-20 flex w-[22.5rem] max-w-full flex-col gap-6 overflow-y-auto overflow-x-hidden rounded-r-admin-card border-l-2 border-ink bg-paper px-3 py-3 shadow-raised"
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

/** The note on a draft that an earlier visit left: how many changes it holds, and its Discard button. */
function KeptNote({ draft, count }: { draft: Draft; count: number }) {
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

/** The draft's count, evidence, Discard and Review and save, at the foot of the panel (HSA-451, HSA-533). */
function DraftSaveBar({ draft, recent, drawerRef }: { draft: Draft; recent: RecentEvidence[]; drawerRef: RefObject<HTMLDivElement | null> }) {
  const count = draft.count;
  const { problems, conflicts } = drawerProblems(draft);
  const problemCount = problems.length + conflicts.length + (draft.draftProblem ? 1 : 0);
  // The problems are at the top of the panel's body, which scrolls away from the bar: the bar says so and leads there.
  const showProblems = () => {
    drawerRef.current?.scrollIntoView({ block: "start" });
    drawerRef.current?.focus({ preventScroll: true });
  };
  return (
    <SaveBar
      place="panel"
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
function useProposal(showId: number, proposals: ShowProposal[], draft: Draft) {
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
 * "About this show" (HSA-533): the show's own facts as six open cards in a two-column grid. When
 * and where, Bill, Lineup, Recordings, Page text and notes, and Sources. Each field's label sits
 * above it, as on every record's cards.
 */
function AboutShow({ show, stored }: { show: ShowEditData; stored: ReactNode }) {
  return (
    <LabelsAbove value>
      <CardGrid>
        <WhenAndWhereCard />
        <BillSection />
        <LineupSection />
        <RecordingsSection />
        <PageTextCard />
        <SourcesCard legacy={show.legacy} stored={stored} />
      </CardGrid>
    </LabelsAbove>
  );
}

interface Props {
  show: ShowEditData;
  steps?: IndexSteps;
  recent: RecentEvidence[];
  kept: unknown;
  stored: ReactNode;
  proposals?: ShowProposal[];
}

/**
 * The show editor. Every part writes into one draft that the page holds, and the server keeps it,
 * so a draft started on one device opens on another. Nothing saves on each action. The save bar
 * saves a draft of one change; "Review and save" lists every change with a tick and shows the
 * server's preview of the ticked ones, which Save applies as one changeset.
 *
 * The layout is the one record shell (HSA-527, HSA-533): the list card holds the show's header in
 * its band's colour, the "About this show" row and the setlist; the panel shows the show's own
 * facts as cards, or the selected row in the segment panel. History opens from the ⋯ menu in a
 * drawer over the panel.
 */
export function ShowEditor({ show, steps = NO_STEPS, recent, kept, stored, proposals = [] }: Props) {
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
  // A save reads the show again, so the outside links follow it.
  const panelFacts = useMemo(() => Object.fromEntries(Object.entries(show.panels).map(([key, panel]) => [key, panel.facts])), [show.panels]);
  const history = (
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
  );
  return (
    <EditorProvider value={{ doc: draft.doc, showSlug: show.slug, recordings: show.recordings, recordingTypes: show.recordingTypes, linkSystems: show.linkSystems, workPassageRows: show.workPassageRows ?? [], update: draft.update, marks: draft.marks, onlyMoved: draft.onlyMoved, proposed: proposal.marks, setTypes: show.setTypes, showTypes: show.showTypes, eventKinds: show.eventKinds, hunter: show.hunter, incompleteReasons: show.incompleteReasons, lineupBands: show.lineupBands, instruments: show.instruments, panelFacts, openHistory, referenceKinds: show.referenceKinds, evidence: draft.choice, recentEvidence: recent, leave: draft.keep, unsaved: count > 0, pending: draft.busy, madeNew, fail: draft.fail, focus }}>
      <RowToolsProvider>
        <ShowShell show={show} steps={steps} recent={recent} stored={stored} draft={draft} proposal={proposal.notice} openHistory={openHistory} menuButton={showMenuButton} history={history} />
      </RowToolsProvider>
    </EditorProvider>
  );
}

interface ShellProps {
  show: ShowEditData;
  steps: IndexSteps;
  recent: RecentEvidence[];
  stored: ReactNode;
  draft: Draft;
  proposal: ProposalNotice;
  openHistory: (record: HistoryRecord | null) => void;
  menuButton: RefObject<HTMLButtonElement | null>;
  history: ReactNode;
}

/**
 * The show in the record shell (HSA-533). The list card: the band's colour, the band and the bill
 * ("Comfort · opened for Big Band"), the date and time, the place; then "About this show" and the
 * setlist. The panel: "About this show" while no row is selected, else the selected row.
 */
function ShowShell({ show, steps, recent, stored, draft, proposal, openHistory, menuButton, history }: ShellProps) {
  const { doc } = useEditor();
  const tools = useRowTools();
  const problemsBox = useRef<HTMLDivElement>(null);
  // The Show ⋯ menu (HSA-355): "Cite the whole show…" opens the show's cite form at the top of the
  // panel; "Changes to this show" opens History on the show. Closed, the focus goes back to the menu.
  const [citingShow, setCitingShow] = useState(false);
  // "Delete this show…" (HSA-393) opens the delete review at the top of the panel.
  const [deletingShow, setDeletingShow] = useState(false);
  const actions: ShowMenuActions = {
    onCite: () => setCitingShow(true),
    onHistory: () => openHistory(null),
    onChanges: () => openHistory({ id: show.id, name: "the show" }),
    onDelete: () => setDeletingShow(true),
    buttonRef: menuButton,
  };
  const menu = useShowMenu(show, actions);
  const closing = (close: (open: boolean) => void) => () => {
    close(false);
    menuButton.current?.focus();
  };
  const about = tools.open === null;
  const kind = showCardKind(doc.show.bandLabel, editedShowBill(show.bill, { bandId: show.band?.id ?? null, hunterId: show.hunter?.id ?? null }));
  const date = shortDate({ dateYear: show.year, dateMonth: show.month, dateDay: show.day, dateAsWritten: show.dateAsWritten });
  return (
    <RecordShell
      list={{
        kind,
        name: show.facts.timeLabel ? `${date} · ${show.facts.timeLabel}` : date,
        summary: doc.show.placeLabel ?? "",
        tone: { band: show.theme },
        // The draft stays on the server, so Back never waits.
        back: <BackToIndex onLeave={() => void draft.keep()} />,
        about: { noun: "show", href: `/admin/shows/${show.id}`, note: "date, bill, sources", onSelect: () => tools.openRow(null) },
        aboutSelected: about,
        children: (
          <div className="flex flex-col gap-3 px-2 pb-3">
            <SetsSection />
          </div>
        ),
      }}
      panel={{
        context: about ? "About this show" : "A segment of this show",
        name: show.title,
        tools: <ProposalButton {...proposal} />,
        steps: { ...steps, label: stepsLabel("/admin/shows"), noun: "show", hover: DRAFT_STAYS, onLeave: draft.keep },
        menu,
        foot: <DraftSaveBar draft={draft} recent={recent} drawerRef={problemsBox} />,
        overlay: history,
        children: (
          <>
            <ShowNotices draft={draft} proposal={proposal} drawerRef={problemsBox} />
            <KeptNote draft={draft} count={draft.count} />
            {deletingShow ? <ShowDelete showId={show.id} onClose={closing(setDeletingShow)} /> : null}
            {citingShow ? <RecordCite recordKey="show" name="the show" aspects={CITED_FACTS.show} onClose={closing(setCitingShow)} /> : null}
            {about ? (
              <>
                {/* Opened from a song's performances, a show with no row of the song says so and steps on. */}
                {tools.fromWork !== null && panelRowKeys(doc, tools.fromWork).length === 0 ? <SegmentPanel steps={steps} onLeave={draft.keep} /> : null}
                <ShowReference show={show} count={draft.count} />
                <AboutShow show={show} stored={stored} />
              </>
            ) : (
              <SegmentPanel steps={steps} onLeave={draft.keep} />
            )}
          </>
        ),
      }}
    />
  );
}
