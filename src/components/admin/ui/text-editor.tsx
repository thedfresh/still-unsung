"use client";

import { useDeferredValue, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { MarkdownBody } from "@/components/ui/markdown-body";
import { insertLink, openLink } from "@/lib/records/wikilink-text";
import { BUTTON_CLASS, FIELD_CLASS, HINT_CLASS, INPUT_CLASS } from "./styles";
import { SuggestionList, UnmatchedList, useLinkRows, useUnmatchedLinks, type LinkRow } from "./text-editor-links";
import { TextEditorToolbar } from "./text-editor-toolbar";

interface Props {
  /** The name of the box for a screen reader, and of its preview: "Page text of the show". */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The rows the box starts with; it grows with its text. */
  rows?: number;
  hint?: string;
  disabled?: boolean;
  /** False for a text that holds no wikilinks (the stored text of a source): no `[[` suggestions, no check. */
  links?: boolean;
  /**
   * True: the short toolbar over the box (B, I, "Link a record", "Paste long text", Preview), the
   * page text's (HSA-536). Preview then takes the box's place at every width.
   */
  toolbar?: boolean;
  /** More buttons in the toolbar (`TextEditorToolbar`). Such a text is a long page: the box scrolls, so its toolbar stays in reach. */
  tools?: (insert: (text: string) => void) => ReactNode;
  /** What the toolbar's Preview opens in place of the Markdown preview (`TextEditorToolbar`). */
  previewPage?: () => void;
}

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** The box grows with its text. A browser with no layout (a test) reports no height: the rows stay. */
function useGrowingBox(value: string, mode: string) {
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    if (el.scrollHeight > 0) el.style.height = `${el.scrollHeight + 2}px`;
  }, [value, mode]);
  return box;
}

/**
 * The one editor of long text in the admin (HSA-505): the page text of every record, every note
 * and the stored text of a source. Markdown in a box that grows with its text. From 1400 px a live
 * preview stands beside it; under that a Write/Preview switch shows one at a time.
 *
 * `[[` opens suggestions by name (shows by date and place, songs, people, places); Enter writes
 * the wikilink the resolver reads. A line under the box lists each wikilink that matches no
 * record, as the public page reads it, after a paste and before a save, with a button that selects
 * it in the text. Who sees a note is the `VisibilitySwitch`, not part of this box.
 */
export function TextEditor({ label, value, onChange, rows = 6, hint, disabled = false, links = true, toolbar = false, tools, previewPage }: Props) {
  const listId = useId();
  const [mode, setMode] = useState<"write" | "preview">("write");
  const box = useGrowingBox(value, mode);
  const [caret, setCaret] = useState(0);
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const nextCaret = useRef<number | [number, number] | null>(null);
  // "Text of note 1 on the show" is previewed as "note 1 on the show".
  const lower = lowerFirst(label.replace(/^Text of /, ""));
  // After a pick the caret goes after the new link; after a toolbar edit, the edit's selection is set.
  useLayoutEffect(() => {
    if (nextCaret.current === null || !box.current) return;
    const [start, end] = typeof nextCaret.current === "number" ? [nextCaret.current, nextCaret.current] : nextCaret.current;
    if (toolbar) box.current.focus();
    box.current.setSelectionRange(start, end);
    nextCaret.current = null;
  });

  const { unmatched, paste } = useUnmatchedLinks(value, links);
  const open = links ? openLink(value, caret) : null;
  const typed = open && open.start !== dismissed ? open.query : "";
  const { rows: found, empty, problem } = useLinkRows(typed);
  const current = found && found.length > 0 ? Math.min(active, found.length - 1) : -1;
  const listShown = found !== null && found.length > 0 && open !== null && typed !== "";

  function pick(row: LinkRow) {
    if (!open) return;
    const next = insertLink(value, open, box.current?.selectionStart ?? caret, row.link);
    nextCaret.current = next.caret;
    setCaret(next.caret);
    setActive(0);
    onChange(next.text);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // With no suggestions open, every key goes on to the box around (Escape closes a dialog).
    if (!listShown || !open) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current + (event.key === "ArrowDown" ? 1 : -1) + found.length) % found.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      pick(found[current]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(open.start);
    }
  }

  function find(raw: string) {
    const start = value.indexOf(raw);
    if (start === -1) return;
    setMode("write");
    // The box shows again after this render; select the link then.
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(start, start + raw.length);
    });
  }

  // With the toolbar, Preview takes the box's place at every width; without it, the two stand side by side from 1400 px.
  const wide = toolbar ? "" : "min-[1400px]:";
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {toolbar ? (
        <TextEditorToolbar
          box={box}
          value={value}
          disabled={disabled}
          lower={lower}
          preview={mode === "preview"}
          onPreview={(on) => setMode(on ? "preview" : "write")}
          onPaste={paste}
          tools={tools}
          previewPage={previewPage}
          onEdit={(edit) => {
            nextCaret.current = [edit.start, edit.end];
            setCaret(edit.end);
            setDismissed(null);
            onChange(edit.text);
          }}
        />
      ) : (
        <ViewSwitch lower={lower} mode={mode} setMode={setMode} />
      )}
      <div className={`grid min-w-0 gap-3 ${toolbar ? "" : "min-[1400px]:grid-cols-2"}`}>
        <div className={`${mode === "preview" ? `hidden ${wide}flex` : "flex"} relative min-w-0 flex-col gap-1`}>
          <label className={FIELD_CLASS}>
            {label}
            <textarea
              ref={box}
              value={value}
              rows={rows}
              disabled={disabled}
              aria-autocomplete={links ? "list" : undefined}
              aria-controls={listShown ? listId : undefined}
              aria-activedescendant={listShown && current >= 0 ? `${listId}-${current}` : undefined}
              onChange={(event) => {
                setCaret(event.target.selectionStart);
                setDismissed(null);
                setActive(0);
                onChange(event.target.value);
              }}
              onPaste={paste}
              onKeyDown={onKeyDown}
              onKeyUp={(event) => setCaret(event.currentTarget.selectionStart)}
              onClick={(event) => setCaret(event.currentTarget.selectionStart)}
              onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
              className={`${INPUT_CLASS} resize-none ${tools ? "max-h-[65dvh] overflow-y-auto" : "overflow-hidden"}`}
            />
            {hint ? <span className="text-small font-normal text-muted">{hint}</span> : null}
          </label>
          {listShown ? <SuggestionList id={listId} rows={found} current={current} onPick={pick} /> : null}
          {open && typed !== "" && empty ? <p className={HINT_CLASS}>No record has that name.</p> : null}
          {problem ? (
            <p role="alert" className="text-small font-semibold text-danger">
              {problem}
            </p>
          ) : null}
        </div>
        <Preview label={`Preview of ${lower}`} value={value} className={mode === "write" ? `hidden ${wide}flex` : "flex"} />
      </div>
      <UnmatchedList links={unmatched} onFind={find} />
    </div>
  );
}

/** Write or Preview, one at a time, under 1400 px: the box with no toolbar. */
function ViewSwitch({ lower, mode, setMode }: { lower: string; mode: "write" | "preview"; setMode: (mode: "write" | "preview") => void }) {
  const BUTTON = BUTTON_CLASS.secondary;
  return (
    <div role="group" aria-label={`View of ${lower}`} className="flex gap-2 min-[1400px]:hidden">
      <button type="button" className={BUTTON} aria-pressed={mode === "write"} aria-label={`Write ${lower}`} onClick={() => setMode("write")}>
        Write
      </button>
      <button type="button" className={BUTTON} aria-pressed={mode === "preview"} aria-label={`Preview ${lower}`} onClick={() => setMode("preview")}>
        Preview
      </button>
    </div>
  );
}

/** The preview. A long text renders at a lower priority, so typing stays quick. */
function Preview({ label, value, className }: { label: string; value: string; className: string }) {
  const shown = useDeferredValue(value);
  return (
    <div role="region" aria-label={label} className={`${className} min-w-0 flex-col gap-2 rounded-card border border-line p-3`}>
      {shown.trim() === "" ? <p className={HINT_CLASS}>Nothing to show yet.</p> : <MarkdownBody source={shown} />}
    </div>
  );
}
