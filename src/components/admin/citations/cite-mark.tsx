"use client";

import { useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { sourceExistsAction } from "@/app/admin/picker-action";
import { citationLine, citationsOf, factOf } from "@/lib/citations/cite";
import type { KeptEntries } from "./citation-fields";
import { CiteForm, type CiteProps } from "./cite-form";
import { CitePanel, focusSoon } from "./cite-panel";
import { useSourceInHand, valuesOfHand } from "./source-in-hand";

interface Props extends Omit<CiteProps, "aspects"> {
  /** The fact the mark cites; null is the whole record (a mention's mark, HSA-358). */
  aspect: string | null;
  /** Words that tell two marks of the same fact apart: "the bill", "billed as". */
  context?: string;
  /** Whether a source is still stored. Default: the server's answer. The design page's invented source has none to ask about. */
  stored?: (sourceId: number) => Promise<boolean | null>;
  /** Lets a caller act as a click on the mark: a row's ⋯ "Cite this row" (HSA-504). */
  handle?: Ref<CiteMarkHandle>;
}

/** What a caller can do with a mark. */
export interface CiteMarkHandle {
  /** The same as a click on the mark: open the cite form, or cite the source in hand. */
  cite: () => void;
}

/** The words with a capital first letter, for a heading. */
export const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** The server's answer: true or false, or null when it cannot say. */
async function storedOnServer(sourceId: number): Promise<boolean | null> {
  const found = await sourceExistsAction({ sourceId });
  return found.ok ? found.data : null;
}

/**
 * The small "cite" mark at the end of one fact's line (HSA-230, HSA-361, HSA-501). It is muted
 * text with a dotted underline that firms up on hover or focus; a cited fact shows "cited" and the
 * count in ink (gold is for Save only), and hovering or focusing it lists the sources. A click opens
 * the one cite form in the right panel, in place of its cards (`CitePanel`, HSA-539): "Back",
 * Cancel and Escape bring the cards back and return the focus to the mark. While a source is in
 * hand, a click on an uncited fact cites that source at once, with the page and quote last used; a
 * cited fact still opens the form, where each citation can be edited.
 */
export function CiteMark({ aspect, context, stored = storedOnServer, handle, ...props }: Props) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const formId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const { hand, stop } = useSourceInHand();
  // The add form's unsaved entries stay here when Back or Escape closes the form: only Cancel discards them.
  const [kept, setKept] = useState<KeptEntries | null>(null);
  const cited = citationsOf(props.citations ?? [], aspect);
  const what = `${factOf(aspect, props.name)}${context ? ` (${context})` : ""}`;
  // One click cites the source in hand, when the fact has none yet and the record is saved.
  const quick = hand !== null && cited.length === 0 && props.citations !== undefined;
  // While a save is pending or the source is being checked, a one-click cite waits, as the form does.
  const [checking, setChecking] = useState(false);
  const [lost, setLost] = useState<string | null>(null);
  const blocked = quick && (props.pending || checking);

  const close = () => {
    setOpen(false);
    focusSoon(button);
  };
  const click = async () => {
    setLost(null);
    if (!quick || !hand) {
      setOpen((o) => !o);
      return;
    }
    // The source may be deleted or merged since it was kept: check before the cite, and clear the hand if it is gone.
    setChecking(true);
    try {
      const found = await stored(hand.sourceId);
      if (found === null) setLost("Could not check the source in hand. Try again.");
      else if (!found) {
        stop();
        setLost(`The source "${hand.title}" no longer exists. It is no longer in hand.`);
      } else props.onAdd(aspect, valuesOfHand(hand));
    } finally {
      setChecking(false);
    }
  };
  useImperativeHandle(handle, () => ({ cite: () => void click() }));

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
    <span className={FRAME}>
      <button
        ref={button}
        type="button"
        aria-label={name}
        aria-expanded={open}
        aria-controls={open ? formId : undefined}
        aria-describedby={cited.length > 0 ? tipId : undefined}
        data-cited={cited.length > 0 || undefined}
        data-quick={quick || undefined}
        disabled={blocked}
        className={`inline-flex min-h-6 items-center rounded-control px-1 text-small lowercase underline underline-offset-4 ${
          cited.length > 0 ? "font-semibold text-ink decoration-solid hover:decoration-2" : quick ? "font-semibold text-source decoration-solid hover:text-ink" : "text-muted decoration-dotted decoration-2 hover:text-ink hover:decoration-solid focus-visible:text-ink"
        }`}
        onClick={click}
      >
        {cited.length > 0 ? `Cited ${cited.length}` : "Cite"}
      </button>
      {tip}
      {lost ? (
        <span role="alert" className="ml-2 text-small text-body">
          {lost}
        </span>
      ) : null}
      {/* The form takes the panel (HSA-539): it gets the panel's width, not the field's column. */}
      {open ? (
        <CitePanel kicker={aspect === null ? "Cite a record" : "Cite a fact"} title={capital(what)} onClose={close}>
          <div id={formId} className="contents">
            <CiteForm {...props} aspects={[aspect]} kept={kept} onKeep={setKept} onClose={close} />
          </div>
        </CitePanel>
      ) : null}
    </span>
  );
}
