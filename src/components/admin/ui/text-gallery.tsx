"use client";

import { useState } from "react";
import { FlowPanel } from "@/components/admin/show-editor/cite";
import { Part } from "@/components/admin/ui/gallery-part";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { VisibilitySwitch } from "@/components/admin/ui/visibility-switch";

const LONG_TEXT = "A short piece, with **bold** words.\n\nA second paragraph, written elsewhere and pasted here. It names [[song:An invented song that has no record]] to show the check.";

/** The one text editor in its states: empty, with text and a link that matches no record, and as a note with its switch. */
function EditorStates() {
  const [empty, setEmpty] = useState("");
  const [text, setText] = useState(LONG_TEXT);
  const [note, setNote] = useState("A note. Type [[ to link a record.");
  const [readers, setReaders] = useState(false);
  return (
    <div className="flex flex-col gap-4 rounded-card bg-editing p-3">
      <TextEditor label="Empty text (gallery)" rows={3} value={empty} onChange={setEmpty} />
      <TextEditor label="Text with a link that matches no record (gallery)" rows={4} value={text} onChange={setText} />
      <div className="flex flex-col gap-2">
        <TextEditor label="Text of note 1 on the gallery" rows={3} hint="Markdown with wikilinks." value={note} onChange={setNote} />
        <VisibilitySwitch title="note 1 on the gallery" value={readers} onChange={setReaders} />
      </div>
    </div>
  );
}

/** The pop-up boxes: a panel in the flow and the modal, each with the one × in its top-right corner. */
function BoxStates() {
  const [modal, setModal] = useState(false);
  const [panel, setPanel] = useState(true);
  return (
    <div className="flex flex-col gap-3 rounded-card bg-editing p-3">
      {panel ? (
        <FlowPanel label="A panel under its line (gallery)" onClose={() => setPanel(false)}>
          <p>The × is in the top-right corner. Escape closes the box too.</p>
        </FlowPanel>
      ) : (
        <button type="button" className={`${BUTTON_CLASS.secondary} self-start`} onClick={() => setPanel(true)}>
          Open the panel again
        </button>
      )}
      <button type="button" className={`${BUTTON_CLASS.secondary} self-start`} onClick={() => setModal(true)}>
        Open a modal
      </button>
      {modal ? (
        <Modal title="A modal (gallery)" onClose={() => setModal(false)}>
          <p>The same × again, in the same place, with the same size and label.</p>
        </Modal>
      ) : null}
    </div>
  );
}

/** The text editor and the pop-up box, in their states (HSA-505). */
export function TextPart() {
  return (
    <>
      <Part id="text-editor" title="Text editor">
        <p>One editor for page text and every note. From 1400 px the preview stands beside the box. Type [[ for suggestions.</p>
        <EditorStates />
      </Part>
      <Part id="pop-up-box" title="Pop-up box">
        <p>Every box that opens over or beside the page has the shared × in its top-right corner.</p>
        <BoxStates />
      </Part>
    </>
  );
}
