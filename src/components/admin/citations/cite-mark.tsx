"use client";

import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Modal } from "@/components/admin/ui/modal";
import { citationLine, citationsOf, factOf } from "@/lib/citations/cite";
import type { KeptEntries } from "./citation-fields";
import { CiteForm, type CiteProps } from "./cite-form";

interface Props extends Omit<CiteProps, "aspects"> {
  /** The fact the mark cites; null is the whole record (a mention's mark, HSA-358). */
  aspect: string | null;
  /** Words that tell two marks of the same fact apart: "the bill", "billed as". */
  context?: string;
}

/**
 * The small "cite" mark at the end of one fact's line (HSA-230, HSA-361). It is muted text with a
 * dotted underline that firms up on hover or focus; a cited fact shows "cited" and the count in
 * gold, and hovering or focusing it lists the sources. A click opens the cite form in the shared
 * modal (HSA-407, `Modal`): a field's column is too narrow for it. The list of sources floats,
 * narrower than a column. Escape or × closes the form and returns focus to the mark.
 */
export function CiteMark({ aspect, context, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const formId = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // The add form's unsaved entries stay here when Escape closes the modal: only Cancel discards them.
  const [kept, setKept] = useState<KeptEntries | null>(null);
  const cited = citationsOf(props.citations ?? [], aspect);
  const what = `${factOf(aspect, props.name)}${context ? ` (${context})` : ""}`;

  // The sources float under the mark: in the flow they would shift the layout while the mark has focus.
  // They stay narrower than the narrowest column, so no edge clips them.
  const tip =
    cited.length > 0 ? (
      <span
        id={tipId}
        role="tooltip"
        className={`absolute top-full left-0 z-30 mt-1 hidden w-max rounded-control border-2 border-ink bg-paper p-2 text-small text-body shadow-card group-hover/mark:block group-has-[button:focus-visible]/mark:block max-w-56`}
      >
        {`Sources of ${what}: ${cited.map(citationLine).join("; ")}`}
      </span>
    ) : null;
  const mark = (
    <>
      <button
        ref={button}
        type="button"
        // The name starts with the visible text: "Cite the date of the show", "Cited 2: the date of the show".
        aria-label={cited.length > 0 ? `Cited ${cited.length}: ${what}` : `Cite ${what}`}
        aria-expanded={open}
        aria-controls={open ? formId : undefined}
        aria-describedby={cited.length > 0 ? tipId : undefined}
        data-cited={cited.length > 0 || undefined}
        className={`inline-flex min-h-6 items-center rounded-control px-1 text-small lowercase underline underline-offset-4 ${
          cited.length > 0 ? "font-semibold text-gold-darker decoration-solid hover:text-ink" : "text-muted decoration-dotted decoration-2 hover:text-ink hover:decoration-solid focus-visible:text-ink"
        }`}
        onClick={() => setOpen((o) => !o)}
      >
        {cited.length > 0 ? `Cited ${cited.length}` : "Cite"}
      </button>
      {tip}
    </>
  );
  // 32 px tall, as a compact control, so the mark lines up at the end of its fact's line.
  const FRAME = "group/mark relative inline-flex min-h-8 items-center self-start align-middle font-normal";
  return (
    <span ref={wrap} className="contents">
      <span className={FRAME}>{mark}</span>
      {/* A modal (HSA-407): the form gets the width of a dialog, not the field's column. In the body, so no field's styles reach it. */}
      {open
        ? createPortal(
            <Modal title={`Cite ${what}`} onClose={() => setOpen(false)}>
              <div id={formId} className="text-base font-normal">
                <CiteForm {...props} aspects={[aspect]} kept={kept} onKeep={setKept} />
              </div>
            </Modal>,
            document.body,
          )
        : null}
    </span>
  );
}
