"use client";

import { useId, useRef, useState } from "react";
import { citationLine, citationsOf, factOf } from "@/lib/citations/cite";
import type { KeptEntries } from "./citation-fields";
import { CiteForm, type CiteProps } from "./cite-form";
import { CitePopover } from "./cite-popover";
import { useSourceInHand, valuesOfHand } from "./source-in-hand";

interface Props extends Omit<CiteProps, "aspects"> {
  /** The fact the mark cites; null is the whole record (a mention's mark, HSA-358). */
  aspect: string | null;
  /** Words that tell two marks of the same fact apart: "the bill", "billed as". */
  context?: string;
}

/**
 * The small "cite" mark at the end of one fact's line (HSA-230, HSA-361, HSA-501). It is muted
 * text with a dotted underline that firms up on hover or focus; a cited fact shows "cited" and the
 * count in gold, and hovering or focusing it lists the sources. A click opens the one cite form in
 * a popover by the fact (`CitePopover`): focus moves in, Escape closes it and returns focus to the
 * mark. While a source is in hand, a click on an uncited fact cites that source at once, with the
 * page and quote last used; a cited fact still opens the popover, where each citation can be edited.
 */
export function CiteMark({ aspect, context, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const formId = useId();
  const frame = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const { hand } = useSourceInHand();
  // The add form's unsaved entries stay here when Escape closes the popover: only Cancel discards them.
  const [kept, setKept] = useState<KeptEntries | null>(null);
  const cited = citationsOf(props.citations ?? [], aspect);
  const what = `${factOf(aspect, props.name)}${context ? ` (${context})` : ""}`;
  // One click cites the source in hand, when the fact has none yet and the record is saved.
  const quick = hand !== null && cited.length === 0 && props.citations !== undefined;

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const click = () => {
    if (quick && hand) props.onAdd(aspect, valuesOfHand(hand));
    else setOpen((o) => !o);
  };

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
  // The name starts with the visible text: "Cite the date of the show", "Cited 2: the date of the show".
  const name = cited.length > 0 ? `Cited ${cited.length}: ${what}` : quick && hand ? `Cite ${what} from ${hand.title}` : `Cite ${what}`;
  // 32 px tall, as a compact control, so the mark lines up at the end of its fact's line.
  const FRAME = "group/mark relative inline-flex min-h-8 items-center self-start align-middle font-normal";
  return (
    <span ref={frame} className={FRAME}>
      <button
        ref={button}
        type="button"
        aria-label={name}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? formId : undefined}
        aria-describedby={cited.length > 0 ? tipId : undefined}
        data-cited={cited.length > 0 || undefined}
        data-quick={quick || undefined}
        className={`inline-flex min-h-6 items-center rounded-control px-1 text-small lowercase underline underline-offset-4 ${
          cited.length > 0 ? "font-semibold text-gold-darker decoration-solid hover:text-ink" : quick ? "font-semibold text-source decoration-solid hover:text-ink" : "text-muted decoration-dotted decoration-2 hover:text-ink hover:decoration-solid focus-visible:text-ink"
        }`}
        onClick={click}
      >
        {cited.length > 0 ? `Cited ${cited.length}` : "Cite"}
      </button>
      {tip}
      {/* A popover (HSA-501): the form gets the width of a dialog, not the field's column. In the body, so no field's styles reach it. */}
      {open ? (
        <CitePopover title={`Cite ${what}`} anchor={frame} onClose={close}>
          <div id={formId}>
            <CiteForm {...props} aspects={[aspect]} kept={kept} onKeep={setKept} />
          </div>
        </CitePopover>
      ) : null}
    </span>
  );
}
