"use client";

import { useMemo, useRef, useState, type RefObject } from "react";
import { SaveBar } from "@/components/admin/save-bar";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ProposalMarks } from "@/lib/shows/proposal-marks";
import type { ShowEditData } from "@/lib/shows/edit-types";
import type { EditorApi } from "./editor-context";
import type { HistoryRecord } from "./history-panel";
import { drawerProblems } from "./record-header";
import type { useShowDraft } from "./use-show-draft";

/**
 * What a show's draft needs around it, wherever it opens: in the show editor, or beside a song's
 * performance list (HSA-535). Both give the same editor context and the same save bar, so a change
 * made from the song joins the show's draft as it does in the show.
 */

type Draft = ReturnType<typeof useShowDraft>;

/** No proposal is shown: the marks of the editor context while the proposal drawer is closed. */
export const NO_MARKS: ProposalMarks = { marks: new Map(), rows: new Map() };

/** The note on a draft that an earlier visit left: how many changes it holds, and its Discard button. */
export function KeptNote({ draft, count }: { draft: Draft; count: number }) {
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
export function DraftSaveBar({ draft, recent, drawerRef }: { draft: Draft; recent: RecentEvidence[]; drawerRef: RefObject<HTMLDivElement | null> }) {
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

/** Which row's title field takes the focus after the next render (`EditorApi.focus`). */
function useFocusRequest(): EditorApi["focus"] {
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
  return focus;
}

/** What the host adds to the editor context: the agent's proposal marks and the way History opens. */
export interface HostParts {
  proposed: ProposalMarks;
  openHistory: (record: HistoryRecord | null) => void;
}

/** The editor context of a show's draft: the draft, the show's lists, and the host's parts. */
export function useEditorValue(show: ShowEditData, draft: Draft, recent: RecentEvidence[], host: HostParts): EditorApi {
  const focus = useFocusRequest();
  const [madeNew] = useState<EditorApi["madeNew"]>(() => ({ people: [], sources: [] }));
  // A save reads the show again, so the outside links follow it.
  const panelFacts = useMemo(() => Object.fromEntries(Object.entries(show.panels).map(([key, panel]) => [key, panel.facts])), [show.panels]);
  return {
    doc: draft.doc,
    showSlug: show.slug,
    recordings: show.recordings,
    recordingTypes: show.recordingTypes,
    linkSystems: show.linkSystems,
    workPassageRows: show.workPassageRows ?? [],
    update: draft.update,
    marks: draft.marks,
    onlyMoved: draft.onlyMoved,
    proposed: host.proposed,
    setTypes: show.setTypes,
    showTypes: show.showTypes,
    eventKinds: show.eventKinds,
    hunter: show.hunter,
    incompleteReasons: show.incompleteReasons,
    lineupBands: show.lineupBands,
    instruments: show.instruments,
    panelFacts,
    openHistory: host.openHistory,
    referenceKinds: show.referenceKinds,
    evidence: draft.choice,
    recentEvidence: recent,
    leave: draft.keep,
    unsaved: draft.count > 0,
    pending: draft.busy,
    madeNew,
    fail: draft.fail,
    focus,
  };
}
