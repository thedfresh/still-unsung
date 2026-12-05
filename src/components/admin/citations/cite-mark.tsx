"use client";

import { useId, useRef, useState } from "react";
import { useCloseOutside } from "@/components/admin/ui/use-close-outside";
import { citationLine, citationsOf, factOf } from "@/lib/citations/cite";
import { CiteForm, type CiteProps } from "./cite-form";

interface Props extends Omit<CiteProps, "aspects"> {
  /** The fact the mark cites. */
  aspect: string;
  /** Words that tell two marks of the same fact apart: "the bill", "billed as". */
  context?: string;
  /** The form opens in the flow, on a line of its own, at no more than the width of the column (the default); the sources float, narrower than a column. `false` floats both under the mark. */
  inline?: boolean;
}

/**
 * The small "cite" mark at the end of one fact's line (HSA-230, HSA-361). It is muted text with a
 * dotted underline that firms up on hover or focus; a cited fact shows "cited" and the count in
 * gold, and hovering or focusing it lists the sources. A click opens the cite form in the flow,
 * beside the field and never over it (HSA-355).
 * Escape closes the form and returns to the mark.
 */
export function CiteMark({ aspect, context, inline = true, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const formId = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const cited = citationsOf(props.citations ?? [], aspect);
  const what = `${factOf(aspect, props.name)}${context ? ` (${context})` : ""}`;

  useCloseOutside(wrap, open, setOpen);

  // The sources float under the mark: in the flow they would shift the layout while the mark has focus.
  // In the flow of a column (inline) they stay narrower than the narrowest column, so no edge clips them.
  const tip =
    cited.length > 0 ? (
      <span
        id={tipId}
        role="tooltip"
        className={`absolute top-full left-0 z-30 mt-1 hidden w-max rounded-control border-2 border-ink bg-paper p-2 text-small text-body shadow-card group-hover/mark:block group-has-[button:focus-visible]/mark:block ${inline ? "max-w-56" : "max-w-sm"}`}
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
    <span
      ref={wrap}
      className={inline ? "contents" : FRAME}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.preventDefault();
        setOpen(false);
        button.current?.focus();
      }}
    >
      {inline ? <span className={FRAME}>{mark}</span> : mark}
      {open ? (
        <span id={formId} className={inline ? "block w-full max-w-full basis-full rounded-card border-2 border-ink bg-paper p-3 text-base" : "absolute top-full left-0 z-40 mt-1 block w-[28rem] max-w-[90vw] rounded-card border-2 border-ink bg-paper p-3 text-base shadow-card"}>
          <CiteForm {...props} aspects={[aspect]} />
        </span>
      ) : null}
    </span>
  );
}
