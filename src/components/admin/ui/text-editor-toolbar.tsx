"use client";

import { useState, type ReactNode, type RefObject } from "react";
import { insertAt, MARKS, wrapSelection, type TextEdit } from "@/lib/records/text-marks";
import { Modal } from "./modal";
import { BUTTON_CLASS, FIELD_CLASS, INPUT_CLASS } from "./styles";

/** A toolbar button: 36 px high, a white face with a thin line. */
const TOOL = "inline-flex h-9 items-center rounded-button border border-line bg-paper px-3 text-small text-ink hover:bg-surface disabled:opacity-40";

interface Props {
  /** The box the buttons edit. */
  box: RefObject<HTMLTextAreaElement | null>;
  value: string;
  disabled: boolean;
  /** The box's text after an edit, with the selection to set when it shows again. */
  onEdit: (edit: TextEdit) => void;
  /** Tells the box a long text came in, so it checks the links at once. */
  onPaste: () => void;
  preview: boolean;
  onPreview: (preview: boolean) => void;
  /** The text's name in lower case: "page text". */
  lower: string;
  /** More buttons, for the one kind of text that has them (a guide's blocks). Each puts its text in at the caret. */
  tools?: (insert: (text: string) => void) => ReactNode;
  /** Opens the whole page as readers see it, for a text whose page is more than its Markdown. Preview then does this. */
  previewPage?: () => void;
}

/** A toolbar button's look, for a caller's `tools`. */
export const TOOLBAR_BUTTON = TOOL;

/** The selection of the box, or the end of the text when the box was never used. */
function selectionOf(box: HTMLTextAreaElement | null, value: string): [number, number] {
  return box ? [box.selectionStart, box.selectionEnd] : [value.length, value.length];
}

/**
 * The short toolbar over the page text (HSA-536): B and I put Markdown marks round the selection,
 * "Link a record" puts `[[` at the caret so the suggestions open as the curator types a name,
 * "Paste long text" opens a box for a long text that goes in at the caret, and Preview shows the
 * text as readers see it.
 */
export function TextEditorToolbar({ box, value, disabled, onEdit, onPaste, preview, onPreview, lower, tools, previewPage }: Props) {
  const [pasting, setPasting] = useState(false);
  const [long, setLong] = useState("");
  const edit = (make: (start: number, end: number) => TextEdit) => {
    const [start, end] = selectionOf(box.current, value);
    onPreview(false);
    onEdit(make(start, end));
  };
  return (
    <>
      <div role="toolbar" aria-label={`Tools for the ${lower}`} className={`flex flex-wrap items-center gap-1.5 ${tools ? "sticky top-0 z-20 bg-editing py-2" : ""}`}>
        <button type="button" className={`${TOOL} font-bold`} disabled={disabled} aria-label="Bold" onClick={() => edit((s, e) => wrapSelection(value, s, e, MARKS.bold))}>
          B
        </button>
        <button type="button" className={`${TOOL} italic`} disabled={disabled} aria-label="Italic" onClick={() => edit((s, e) => wrapSelection(value, s, e, MARKS.italic))}>
          I
        </button>
        <button type="button" className={TOOL} disabled={disabled} onClick={() => edit((s, e) => insertAt(value, s, e, "[["))}>
          Link a record
        </button>
        <button type="button" className={TOOL} disabled={disabled} onClick={() => setPasting(true)}>
          Paste long text
        </button>
        {tools?.((text) => edit((s, e) => insertAt(value, s, e, text)))}
        <span className="flex-1" />
        <button type="button" className={`${TOOL} border-0 bg-kind-facts-tint`} aria-pressed={previewPage ? undefined : preview} onClick={previewPage ?? (() => onPreview(!preview))}>
          Preview
        </button>
      </div>
      {pasting ? (
        <Modal title="Paste long text" onClose={() => setPasting(false)}>
          <label className={FIELD_CLASS}>
            Long text to add to the {lower}
            <textarea data-autofocus rows={14} value={long} onChange={(event) => setLong(event.target.value)} className={INPUT_CLASS} />
            <span className="text-small font-normal text-muted">It goes in where the cursor was. Wikilinks are checked as it goes in.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={BUTTON_CLASS.primary}
              disabled={long.trim() === ""}
              onClick={() => {
                onPaste();
                edit((s, e) => insertAt(value, s, e, long));
                setLong("");
                setPasting(false);
              }}
            >
              Add the text
            </button>
            <button type="button" className={BUTTON_CLASS.secondary} onClick={() => setPasting(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
