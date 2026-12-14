"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { GroupDraft, useGroupDraft } from "@/components/admin/ui/record-group";
import { saveAdminChangesAction } from "@/app/admin/save-action";
import { ServerReviewPanel } from "@/components/admin/drafts/server-review-panel";
import { useServerReview } from "@/components/admin/drafts/use-server-review";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { evidenceOf } from "@/lib/evidence-choice";
import type { BuiltEdits } from "@/lib/records/edit-values";
import { RecordFrame, type RecordHead } from "./record-frame";
import { SaveRefusal } from "./row-more";
import type { RecordDraft } from "./use-record-draft";
import { SaveBar } from "@/components/admin/save-bar";

const changesWords = (count: number) => `${count} ${count === 1 ? "change" : "changes"}`;

/** The note on a draft that the page opened from an earlier visit, with its Discard button. */
function KeptNote({ draft, busy }: { draft: RecordDraft<unknown>; busy: boolean }) {
  if (draft.unreadable) {
    return (
      <Message tone="info">
        <p>A draft from an earlier version of this editor is kept, but this editor cannot open it. Nothing you change here is kept until you discard it.</p>
        <button type="button" disabled={busy} className={`${BUTTON_CLASS.secondary} self-start`} onClick={draft.discard}>
          Discard the draft
        </button>
      </Message>
    );
  }
  if (!draft.restored) return null;
  return (
    <Message tone="info">
      <p>A draft from an earlier visit is open. Nothing is saved until you save it.</p>
      {draft.stale ? <p>The stored record is newer than the draft. A save will show both versions.</p> : null}
      <button type="button" disabled={busy} className={`${BUTTON_CLASS.secondary} self-start`} onClick={draft.discard}>
        Discard the draft
      </button>
    </Message>
  );
}

/**
 * The frame of every record editor's form: the sections (children), the evidence, the messages and
 * the Save button. The draft is kept on the server (`useRecordDraft`), so it opens again on any
 * device. `build` gives the edits of the draft. A draft of one edit saves at once, unless it
 * changes an address: the server then returns its preview. A larger one opens the review step:
 * the server's preview of the edits, which Save then applies as it is. The form is locked while
 * the review is open; Back to editing unlocks it. `top` goes above the sections: the song
 * editor's previous and next links (HSA-404).
 */
export function EditorForm<D>({ draft, build, recent, top, head, children }: { draft: RecordDraft<D>; build: () => BuiltEdits; recent: RecentEvidence[]; top?: ReactNode; head?: RecordHead; children: ReactNode }) {
  const [problems, setProblems] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const [notes, setNotes] = useState<string[]>([]);
  const review = useServerReview();
  // A save that changes an address writes nothing: its preview opens the review.
  const saver = useAdminSave(saveAdminChangesAction, (made) => review.adopt(made, draft.ref));
  const busy = saver.pending || review.pending;
  // The form is locked while a save or the review is open, so Save applies exactly what was sent.
  const locked = review.readout !== null || review.pending || saver.pending;
  // While the review is open, its modal shows the save's errors: the form behind does not repeat them.
  const reviewing = review.readout !== null || review.pending;

  function save(forceReview = false) {
    const built = build();
    const proof = evidenceOf(draft.evidence);
    const found = [...built.problems, ...("error" in proof ? [proof.error] : [])];
    setProblems(found);
    if (found.length > 0) return;
    if (built.edits.length === 0) {
      setProblems(["Nothing changed."]);
      return;
    }
    draft.flush();
    const input = { edits: built.edits, evidence: "evidence" in proof ? proof.evidence : undefined, draft: draft.ref };
    setCount(built.edits.length);
    setNotes(built.notes ?? []);
    // A draft with a note for the review always opens it: the note says what the change does beyond its edits.
    if (built.edits.length === 1 && !built.notes?.length && !forceReview) saver.save(input);
    else review.open(input);
  }

  // The notices sit at the top of the scrolling cards: the bar says how many there are and the way to them.
  const noticesRef = useRef<HTMLDivElement>(null);
  const serverLines = reviewing ? 0 : saver.messages.length + review.messages.length + saver.conflicts.length + review.conflicts.length;
  const problemCount = problems.length + serverLines + (draft.problem ? 1 : 0);
  const showNotices = () => {
    noticesRef.current?.scrollIntoView({ block: "start" });
    noticesRef.current?.focus({ preventScroll: true });
  };
  // After a save fails, bring the notices into view once: a new problem, not each render.
  const problemKey = [...problems, ...saver.messages, ...review.messages].join("|") + `#${saver.conflicts.length + review.conflicts.length}`;
  useEffect(() => {
    if (head && problemCount > 0) showNotices();
    // Only a change in what the problems say runs this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problemKey]);

  // What the draft and the save have to say: the same lines in the plain form and in the record frame.
  const messages = (
    <>
      {draft.problem ? <Message tone="error">{draft.problem}</Message> : null}
      <SaveProblems messages={problems} conflicts={[]} />
      {reviewing ? null : <SaveProblems messages={[...saver.messages, ...review.messages]} conflicts={[...saver.conflicts, ...review.conflicts]} />}
      {review.readout && notes.length > 0 ? (
        <Message tone="info">
          {notes.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </Message>
      ) : null}
    </>
  );

  // A closed group compares its parts of the draft with the record as read (HSA-517).
  const groupDraft = useGroupDraft(draft.base, draft.work);

  if (head) {
    // In the record frame (HSA-437): the shared save bar holds the evidence, the count, Discard and the way to save.
    // The frame has no submit button, so the form has no submit handler.
    return (
      <form onSubmit={(e) => e.preventDefault()}>
        <RecordFrame
          head={head}
          unsaved={draft.unsaved}
          locked={locked}
          notices={
            <>
              <KeptNote draft={draft as RecordDraft<unknown>} busy={busy} />
              <div id="record-notices" ref={noticesRef} tabIndex={-1} className="flex scroll-mt-32 flex-col gap-4 outline-none">
                {messages}
              </div>
            </>
          }
        >
          <GroupDraft value={groupDraft}>
            <SaveRefusal.Provider value={problemCount > 0 ? problemKey : ""}>{children}</SaveRefusal.Provider>
          </GroupDraft>
        </RecordFrame>
        <SaveBar
          count={build().edits.length}
          unsaved={draft.unsaved}
          problemCount={problemCount}
          onShowProblems={showNotices}
          choice={draft.evidence}
          onChoice={draft.setEvidence}
          recent={recent}
          pending={busy}
          reviewing={reviewing}
          onDiscard={draft.discard}
          onSaveOne={() => save()}
          onReview={() => save(true)}
        />
        {reviewing ? <ServerReviewPanel review={review} saveLabel={`Save ${changesWords(count)}`} onSave={() => review.apply()} onBack={review.close} /> : null}
      </form>
    );
  }

  return (
    <form
      className="flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      {top}
      <fieldset disabled={locked} className="m-0 flex min-w-0 flex-col gap-6 border-0 p-0">
        <KeptNote draft={draft as RecordDraft<unknown>} busy={busy} />
        <SaveRefusal.Provider value={problemCount > 0 ? problemKey : ""}>{children}</SaveRefusal.Provider>
      </fieldset>
      <div className="sticky bottom-0 z-10 flex flex-col gap-2 bg-paper p-2 text-ink">
        <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
          <EvidencePicker value={draft.evidence} onChange={draft.setEvidence} recent={recent} />
        </fieldset>
        {messages}
        {/* The button stays under the modal: it is where focus returns when the modal closes. */}
        <button type="submit" disabled={busy || !saver.ready} aria-busy={busy || undefined} className={`${BUTTON_CLASS.save} self-start`}>
          {busy ? "Saving…" : "Save"}
        </button>
        {reviewing ? <ServerReviewPanel review={review} saveLabel={`Save ${changesWords(count)}`} onSave={() => review.apply()} onBack={review.close} /> : null}
      </div>
    </form>
  );
}
