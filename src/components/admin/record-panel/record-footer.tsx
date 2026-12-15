"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { PAGE_TEXT_HINT } from "@/components/admin/record-editor/panel-text";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { CancelClose } from "@/components/admin/ui/cancel-close";
import { COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { PanelFields } from "@/lib/records/edit-types";

export interface RecordFooterProps {
  /** The record in words: "the show", "set 2", "segment 3 Song", "mention 1 on the show". */
  name: string;
  value: PanelFields;
  onChange: (patch: Partial<PanelFields>) => void;
  /** True while a save runs. */
  pending: boolean;
  /** Other controls on the footer's line, after the two of the footer. */
  children?: ReactNode;
  /** False: the card's strip sets who sees the record ("Public ▾", the show: HSA-555), so the footer has no check box. */
  publicBox?: boolean;
}

/**
 * The record footer (HSA-351) of a record of the show editor: the show, a set, the opened row,
 * and (HSA-358) a bill row, a lineup entry, a singer entry and a mention in their record panel.
 * One line with the "Public" check box and "+ Page text", which opens the record's Markdown page
 * text with its preview (the shared `TextEditor`). A record with page text opens with the text
 * shown. Every change goes into the draft; the review lists it and the save writes it.
 */
export function RecordFooter({ name, value, onChange, pending, children, publicBox = true }: RecordFooterProps) {
  const [open, setOpen] = useState(value.pageText !== "");
  // The page text when the box opened: Cancel and × put it back and close the box (HSA-555).
  const [before, setBefore] = useState(value.pageText);
  const box = useRef<HTMLDivElement>(null);
  // "+ Page text" moves the focus into the box it opens.
  const focusBox = useRef(false);
  useEffect(() => {
    if (!open || !focusBox.current) return;
    focusBox.current = false;
    box.current?.querySelector("textarea")?.focus();
  }, [open]);
  return (
    <div role="group" aria-label={`Page text and visibility of ${name}`} className="flex flex-col gap-2 border-t border-line pt-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {publicBox ? (
          <label className={COMPACT_CHOICE_CLASS}>
            <input
              type="checkbox"
              className={COMPACT_CHOICE_INPUT_CLASS}
              aria-label={`Public: readers can see ${name}`}
              disabled={pending}
              checked={value.publicMark}
              onChange={(e) => onChange({ publicMark: e.target.checked })}
            />
            Public
          </label>
        ) : null}
        {open ? null : (
          <button
            type="button"
            disabled={pending}
            className={TEXT_BUTTON_CLASS}
            aria-label={value.pageText === "" ? `Add page text to ${name}` : `Open the page text of ${name}`}
            onClick={() => {
              focusBox.current = true;
              setBefore(value.pageText);
              setOpen(true);
            }}
          >
            {value.pageText === "" ? "+ Page text" : "Page text"}
          </button>
        )}
        {children}
      </div>
      {open ? (
        <div ref={box} className="flex flex-col gap-1">
          <TextEditor label={`Page text of ${name}`} rows={5} hint={PAGE_TEXT_HINT} value={value.pageText} onChange={(pageText) => onChange({ pageText })} />
          <span className="self-end">
            <CancelClose
              cancelName={`Cancel the page text of ${name}`}
              closeWords={`Close the page text of ${name} without saving`}
              disabled={pending}
              onCancel={() => {
                if (value.pageText !== before) onChange({ pageText: before });
                setOpen(false);
              }}
            />
          </span>
        </div>
      ) : null}
    </div>
  );
}
