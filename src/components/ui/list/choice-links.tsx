"use client";

import { PILL, PILL_OFF, PILL_ON } from "@/components/ui/show/pill";
import type { PickOption } from "./instant-parts";

/**
 * A row of quick choices of an instant list (HSA-682): one link for each value of one address
 * parameter, such as the song list's "who wrote it" groups. The server applies the choice.
 */
export interface ChoiceField {
  /** The parameter in the address, such as "group". */
  name: string;
  /** The row's name, for a screen reader. */
  label: string;
  options: readonly PickOption[];
  /** The value on now, or null. */
  on: string | null;
  /** The parameters that a choice turns off, such as the "Written by" pick. */
  clears: readonly string[];
}

/**
 * The address of a choice: the address now with the choice on, or with it off when it is on
 * already (a second click clears it). The parameters it clears go.
 */
export function choiceSearch(field: ChoiceField, value: string, search: string): string {
  const params = new URLSearchParams(search);
  for (const name of field.clears) params.delete(name);
  if (field.on === value) params.delete(field.name);
  else params.set(field.name, value);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/**
 * The quick choices as plain links, so each has its own address and works with no script. The
 * choice on is dark gold and `aria-current`. Each shows its count. On a phone the row wraps.
 */
export function ChoiceLinks({ field, hrefOf, onChoose }: { field: ChoiceField; hrefOf: (value: string) => string; onChoose: (value: string) => void }) {
  return (
    <nav aria-label={field.label}>
      <ul className="flex flex-wrap gap-2">
        {field.options.map((option) => {
          const on = field.on === option.value;
          const href = hrefOf(option.value);
          return (
            <li key={option.value}>
              <a
                href={href}
                aria-current={on ? "true" : undefined}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
                  event.preventDefault();
                  onChoose(option.value);
                }}
                className={`${PILL} ${on ? PILL_ON : PILL_OFF}`}
              >
                {option.label}
                {/* The space keeps the name and the count apart for a screen reader ("Hunter 3"); the flex gap draws it. */}
                {option.count !== undefined && (
                  <>
                    {" "}
                    <span className={on ? "" : "text-body"}>{option.count}</span>
                  </>
                )}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
