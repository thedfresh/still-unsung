"use client";

import { useState } from "react";
import { listenChoiceAction } from "@/app/admin/picker-action";
import { RecordingPicker } from "@/components/admin/recording-picker";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { TOOLBAR_BUTTON } from "@/components/admin/ui/text-editor-toolbar";
import { DEEPER_BLOCK_TEXT, listenBlockText } from "@/lib/guide-pages/blocks";
import type { RecordingChoice } from "@/lib/recordings/show-date-query";

/**
 * The two buttons a guide's text has over any other (HSA-57). "Add a recording" picks one by the
 * date of its show and puts a Listen block at the cursor; "Add further study" puts a Go deeper
 * block there to fill in. The curator never types an ID.
 */
export function GuideBlockTools({ insert }: { insert: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<RecordingChoice | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setOpen(false);
    setChoice(null);
    setProblem(null);
  };
  async function add() {
    if (!choice) return;
    setBusy(true);
    const answer = await listenChoiceAction({ recordingId: choice.id });
    setBusy(false);
    if (!answer.ok) return setProblem("The recording could not be read. Try again.");
    if (!answer.data) return setProblem("This recording has no Live Music Archive item or its show has no year, so the page cannot play it.");
    insert(listenBlockText(answer.data));
    close();
  }
  return (
    <>
      <button type="button" className={TOOLBAR_BUTTON} onClick={() => setOpen(true)}>
        Add a recording
      </button>
      <button type="button" className={TOOLBAR_BUTTON} onClick={() => insert(DEEPER_BLOCK_TEXT)}>
        Add further study
      </button>
      {open ? (
        <Modal title="Add a recording" onClose={close}>
          <RecordingPicker
            value={choice}
            onChange={(next) => {
              setChoice(next);
              setProblem(null);
            }}
          />
          <p>It goes in where the cursor was, beside the paragraph above it. Then write why to listen.</p>
          {problem ? (
            <p role="alert" className="text-small font-semibold text-danger">
              {problem}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BUTTON_CLASS.primary} disabled={!choice || busy} onClick={add}>
              Add the recording
            </button>
            <button type="button" className={BUTTON_CLASS.secondary} onClick={close}>
              Cancel
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
