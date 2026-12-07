"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { BUTTON_CLASS } from "./styles";

interface Props {
  title: string;
  /** Escape and the × call this. Neither acts while `busy`. A click on the backdrop does nothing. */
  onClose: () => void;
  /** True while a save runs: the modal cannot close. */
  busy?: boolean;
  /** The classes of the frame's body, when a page needs another layout. */
  bodyClassName?: string;
  children: ReactNode;
}

const CONTROLS = "input:not([type=hidden]), select, textarea, button, a[href]";

/** The first enabled control: the one marked `data-autofocus`, else the first field or button of the body. */
function firstControl(body: HTMLElement): HTMLElement | null {
  const usable = (el: HTMLElement) => !el.matches(":disabled") && !el.closest("[hidden]");
  const marked = Array.from(body.querySelectorAll<HTMLElement>("[data-autofocus]")).find(usable);
  return marked ?? Array.from(body.querySelectorAll<HTMLElement>(CONTROLS)).find(usable) ?? null;
}

/**
 * The control the curator last used outside a modal. A modal is often mounted after its opener
 * has lost focus (the opener is disabled while the preview is made), and Safari does not focus
 * a button on a click: so the last focus or click is the opener, not `document.activeElement`.
 */
let lastControl: HTMLElement | null = null;
if (typeof document !== "undefined") {
  const note = (event: Event) => {
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("button, a[href], input, select, textarea") : null;
    if (target && !target.closest("dialog")) lastControl = target;
  };
  document.addEventListener("focusin", note, true);
  document.addEventListener("click", note, true);
}

/**
 * The one frame for every admin overlay that asks the curator to finish something (HSA-408):
 * Review and save, and the citation form. A native dialog opened with `showModal`, so the page
 * behind is inert and dimmed, and focus stays inside. Mount it to open it, unmount it to close it.
 * Escape and the × close it unless `busy`. Focus goes to the first field or the main action
 * (mark it `data-autofocus`) on open, and back to the button that opened it on close.
 */
export function Modal({ title, onClose, busy = false, bodyClassName = "flex flex-col gap-3", children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const closer = useRef(onClose);
  const titleId = useId();

  const placed = useRef(false);
  const working = useRef(busy);
  // True from the owner's unmount: the dialog's own `close` event then needs no answer.
  const leaving = useRef(false);

  // Open first: an effect that runs later in the same pass may then focus a control.
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    const opener = lastControl;
    leaving.current = false;
    if (!el.open) el.showModal();
    return () => {
      leaving.current = true;
      if (el.open) el.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    closer.current = onClose;
    working.current = busy;
    // A control that is disabled when the modal opens (Save, while the preview is made) takes
    // focus when it becomes enabled, unless focus has already settled on a control.
    if (!placed.current && body.current) {
      const first = firstControl(body.current);
      if (first) {
        first.focus();
        placed.current = true;
      }
    }
  });

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      // Escape: stop the browser closing it, so that `busy` and the owner's state decide.
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) closer.current();
      }}
      // Chrome cannot cancel a second Escape: it closes the dialog while this component stays
      // mounted. While `busy`, open it again, so the save's errors are never in a hidden dialog.
      // Otherwise the dialog is closed, and the owner learns of it.
      onClose={(event) => {
        const el = event.currentTarget;
        if (leaving.current || el.open) return;
        if (working.current) el.showModal();
        else closer.current();
      }}
      className="m-auto max-h-[90vh] w-[min(96vw,52rem)] overflow-y-auto rounded-card border-2 border-gold-darker bg-paper p-0 text-ink backdrop:bg-ink/50 backdrop:backdrop-blur-[2px]"
    >
      <div className="flex flex-col gap-3 p-3">
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" aria-label="Close" disabled={busy} className={BUTTON_CLASS.secondary} onClick={() => closer.current()}>
            ×
          </button>
        </div>
        <div ref={body} className={bodyClassName}>
          {children}
        </div>
      </div>
    </dialog>
  );
}
