"use client";

import type { ReactNode } from "react";
import { Combobox, type ComboOption } from "@/components/ui/combobox";

interface Props {
  id: string;
  text: string;
  setText: (text: string) => void;
  options: ComboOption[] | null;
  onSelect: (option: ComboOption) => void;
  listLabel: string;
  placeholder: string;
  inputClassName: string;
  /** Where the search icon sits in the box, and its colour. */
  iconClassName: string;
  after?: ReactNode;
  emptyText?: string;
  problem?: string | null;
}

/**
 * The field of a search box that finds the archive: the label "Search the archive", the shared
 * predictive drop-down (`Combobox`) as the form field `q`, and the search icon inside the box. The
 * public header box and the admin top bar's box (HSA-526) use it; each sets its own look and picks.
 */
export function SearchField({ id, text, setText, iconClassName, ...rest }: Props) {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        Search the archive
      </label>
      <Combobox id={id} name="q" value={text} onValueChange={setText} {...rest}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`pointer-events-none absolute ${iconClassName}`} fill="none" stroke="currentColor">
          <circle cx="11" cy="11" r="7" strokeWidth="2" />
          <path d="M20 20l-4-4" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </Combobox>
    </>
  );
}
