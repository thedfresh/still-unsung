"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Line } from "@/components/admin/ui/compact";
import { menuKeys } from "@/components/admin/ui/menu-keys";
import { useCloseOutside } from "@/components/admin/ui/use-close-outside";
import { CERTAINTY, certaintyWord, isDoubt } from "@/lib/certainty";

/**
 * "How sure", as a word after the value it qualifies (HSA-501). "Confirmed" is quiet grey text;
 * Probable, Possible and Not known are an amber tag. A click on the word opens the levels as a
 * short menu. Keys: Enter, Space and ↓ open it on the current level, ↑ on the last; ↑ ↓ Home End
 * move; Enter or Space picks; Escape closes and returns to the word; Tab and a click outside close
 * it. `fact` names the fact in words ("the date"); the button's name is "<word>: how sure <fact>".
 * `options` narrows the levels a page offers (the stored level always stays in the list).
 */
export function HowSure({ fact, value, onChange, options = CERTAINTY, disabled = false }: { fact: string; value: string; onChange: (value: string) => void; options?: ReadonlyArray<readonly [string, string]>; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const levels = options.some(([v]) => v === value) ? options : [...options, [value, certaintyWord(value)] as const];
  const items = () => Array.from(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);
  const [start, setStart] = useState<"current" | "last">("current");

  useCloseOutside(wrap, open, setOpen);
  useEffect(() => {
    if (!open) return;
    const all = items();
    (start === "last" ? all.at(-1) : all.find((el) => el.getAttribute("aria-checked") === "true") ?? all[0])?.focus();
  }, [open, start]);

  function pick(next: string) {
    setOpen(false);
    button.current?.focus();
    if (next !== value) onChange(next);
  }

  function onButtonKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    setStart(event.key === "ArrowUp" ? "last" : "current");
    setOpen(true);
  }

  function onMenuKey(event: KeyboardEvent<HTMLUListElement>) {
    menuKeys(event, items(), (toOpener) => {
      setOpen(false);
      if (toOpener) button.current?.focus();
    });
  }

  const word = certaintyWord(value);
  const tag = isDoubt(value) ? "rounded-pill border border-doubt bg-doubt-tint px-2 font-semibold text-doubt" : "px-1 text-muted";
  return (
    <span ref={wrap} className="relative inline-flex min-h-8 items-center self-start align-middle font-normal">
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${word}, how sure: ${fact}`}
        data-how-sure={value}
        className={`inline-flex min-h-6 items-center text-small hover:underline focus-visible:underline disabled:opacity-60 ${tag}`}
        onClick={() => {
          setStart("current");
          setOpen((o) => !o);
        }}
        onKeyDown={onButtonKey}
      >
        {word}
      </button>
      {open ? (
        <ul id={menuId} role="menu" aria-label={`How sure: ${fact}`} onKeyDown={onMenuKey} className="absolute top-full left-0 z-30 mt-1 flex w-max min-w-32 flex-col rounded-control border-2 border-ink bg-editing p-1 shadow-raised">
          {levels.map(([level, text]) => (
            <li key={level} role="none">
              <button type="button" role="menuitemradio" aria-checked={level === value} className="flex min-h-8 w-full items-center rounded-control px-2 text-left text-small text-ink hover:bg-ground focus-visible:bg-ground aria-checked:font-semibold" onClick={() => pick(level)}>
                {text}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </span>
  );
}

/**
 * One fact on a line (HSA-501): the label at the left, the value, then how sure it is and its cite
 * mark. `sure` is the `HowSure` word; `cite` is the cite mark. Both are optional: a fact with no
 * doubt shows the value and the mark only.
 */
export function FactLine({ label, htmlFor, labelId, value, sure, cite }: { label: string; htmlFor?: string; labelId?: string; value: ReactNode; sure?: ReactNode; cite?: ReactNode }) {
  return (
    <Line label={label} htmlFor={htmlFor} labelId={labelId}>
      {value}
      {sure}
      {cite}
    </Line>
  );
}
