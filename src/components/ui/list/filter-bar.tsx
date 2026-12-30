"use client";

import { useRef } from "react";
import { PanelBox, usePanels } from "@/components/ui/filter-panels";
import { PillPanel } from "@/components/ui/show/pill-panels";
import { Chevron, Pill } from "@/components/ui/show/pill";
import { LINK } from "@/components/ui/styles";
import { PICK_WORDS, sheetCountText, shownCountText } from "@/lib/data/wording/lists";
import { SEARCH_MAX } from "@/lib/lists/instant";
import { PickList, type PickField, type PickOption } from "./instant-parts";

/** The search field of the filter bar: the height of a pill. */
const SEARCH = "min-h-9 w-full rounded-control border border-line bg-paper px-3 text-small text-ink sm:w-64";
/** The button beside a pill that holds a pick: it clears the pick. */
const CLEAR = "inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill border border-tan bg-cream text-ink hover:border-gold-darker";

/** The words of the link that clears a list's search, tab, sort and filters. */
export const RESET_FILTERS = "Reset all filters";

interface Props {
  /** The ID of the search field, and the start of the other IDs. */
  id: string;
  /** The list's plain GET form: the search field belongs to it. */
  formId: string;
  caption: string;
  searchLabel: string;
  q: string;
  picks: readonly PickField[];
  /** The name each pick pill holds, by the pill's `name`. */
  picked: ReadonlyMap<string, PickOption | undefined>;
  count: { shown: number; total: number };
  noun: [string, string];
  /** The plain list's address while any filter is set, for "Reset all filters"; else null. */
  resetHref: string | null;
  onSearch: (q: string) => void;
  onPick: (name: string, value: string) => void;
  onReset: () => void;
}

/**
 * The filter bar of an instant list (user, 2026-12-23), in the order of the show list's pill row:
 * the search field, the pills, "Reset all filters" while a filter is set, and the count at the
 * right. A pill opens a list of names and shows the picked name, with a button beside it that
 * clears the pick. The panels are the show list's (`usePanels`). On a narrow screen the search
 * field has its own row, the pills are one row that scrolls sideways, as on the show list
 * (user, 2026-12-23), and the count has its own line under them (HSA-673).
 */
export function FilterBar({ id, formId, caption, searchLabel, q, picks, picked, count, noun, resetHref, onSearch, onPick, onReset }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panels = usePanels<string>(rootRef);
  const openPick = picks.find((field) => field.name === panels.open);
  const sheet = panels.phone ? sheetCountText(count.shown, count.total, noun[0], noun[1]) : null;
  return (
    <>
      {/* The filter bar stays in view on a phone while the table scrolls under it. */}
      <div className="sticky top-0 z-10 -mx-4 bg-paper px-4 py-2 sm:-mx-6 sm:px-6">
        <div ref={rootRef} role="search" aria-label={caption} className="relative flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="sr-only">
            {searchLabel}
          </label>
          <input id={id} form={formId} type="search" name="q" value={q} maxLength={SEARCH_MAX} autoComplete="off" placeholder={searchLabel} onChange={(event) => onSearch(event.target.value)} className={SEARCH} />
          {/* The pills: one row, which scrolls sideways on a narrow screen, as on the show list. */}
          <div className="flex min-w-0 flex-1 basis-full items-center gap-2 overflow-x-auto py-1 sm:basis-0">
            {picks.map((field) => {
              const name = picked.get(field.name);
              return (
                <span key={field.name} className="flex shrink-0 items-center gap-1">
                  <Pill on={name !== undefined} {...panels.opener(field.name)}>
                    {name ? `${field.label}: ${name.label}` : field.label}
                    <Chevron className={name ? "" : "text-gold-darker"} />
                  </Pill>
                  {name && (
                    <button type="button" aria-label={PICK_WORDS.clear(field.label)} onClick={() => onPick(field.name, "")} className={CLEAR}>
                      <span aria-hidden="true">×</span>
                    </button>
                  )}
                </span>
              );
            })}
            {resetHref && (
              <a
                href={resetHref}
                onClick={(event) => {
                  event.preventDefault();
                  onReset();
                }}
                className={`${LINK} shrink-0 px-1 text-small`}
              >
                {RESET_FILTERS}
              </a>
            )}
          </div>
          {/* The count: at the right of the pills from 640 px; on a phone its own line under them, as drawn, so it is always in view. */}
          <p role="status" aria-live="polite" className="basis-full whitespace-nowrap text-small text-body sm:shrink-0 sm:basis-auto sm:pl-2">
            {shownCountText(count.shown, count.total, noun[0], noun[1])}
          </p>
          {panels.open !== null && (
            <PanelBox phone={panels.phone} onShade={() => panels.close(true)}>
              {openPick ? (
                <PillPanel id={panels.panelId} label={openPick.label} sheet={sheet} onDone={() => panels.close(true)}>
                  <PickList
                    id={`${id}-${openPick.name}`}
                    field={openPick}
                    onPick={(value) => {
                      panels.close(true);
                      onPick(openPick.name, value);
                    }}
                  />
                </PillPanel>
              ) : null}
            </PanelBox>
          )}
        </div>
      </div>
    </>
  );
}
