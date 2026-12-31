"use client";

import Link from "next/link";
import { Fragment, useEffect, useRef } from "react";
import { PanelBox, usePanels } from "@/components/ui/filter-panels";
import { LINK } from "@/components/ui/styles";
import type { BandGroup } from "@/lib/band-group";
import { PICK_KEYS, pickHref, pickOptionsHref, type LinkFilters, type LinkPill, type PickKey } from "@/lib/shows/link-filters";
import { sheetButtonWords, SHOW_PICK_WORDS, shownOfWords } from "@/lib/shows/show-list";
import { PickerPanel } from "./show-pickers";
import { PickList, type PickOption } from "@/components/ui/list/instant-parts";
import { bandCounts, kindCounts, NO_BROWSER_FILTER, pillWords, sameFilter, shownIds, type BrowserFilter, type ShowFlags } from "@/lib/shows/show-filters";
import type { YearSpan } from "@/lib/validation/show-list";
import { tidyKinds, type KindKey } from "@/lib/shows/show-kinds";
import { DatesPanel, DatesPill } from "./dates-pill";
import { CheckList, PillPanel } from "./pill-panels";
import { Chevron, Pill, PICKED, PICKED_OPENER, PICKED_REMOVE, PILL, PILL_ON } from "./pill";

/** The shows a pill row filters: each show's facts, and the first and last year of them. */
export interface PillScope {
  flags: readonly ShowFlags[];
  span: YearSpan | null;
  /** Every show of the list, when the server loaded only some of them (HSA-674): the count's total. */
  total?: number;
}

type PanelKey = "dates" | "bands" | "kinds" | "venues" | PickKey;

/** True for the panel of a picker: Band or player, Place or Song. */
const isPickKey = (key: PanelKey): key is PickKey => (PICK_KEYS as readonly string[]).includes(key);

/** Toggle one value in a list. */
function toggled<V>(values: readonly V[], value: V): V[] {
  return values.includes(value) ? values.filter((one) => one !== value) : [...values, value];
}

/** The open panel's body: Dates, Band or Kind of show. */
function OpenPanel({ open, id, scope, filter, sheet, onFilter, onDone }: { open: PanelKey; id: string; scope: PillScope; filter: BrowserFilter; sheet: string | null; onFilter: (next: BrowserFilter) => void; onDone: () => void }) {
  if (open === "dates") return <DatesPanel id={id} flags={scope.flags} filter={filter} sheet={sheet} onFilter={onFilter} onDone={onDone} />;
  if (open === "bands") {
    return (
      <PillPanel id={id} label="Band" sheet={sheet} onDone={onDone}>
        <CheckList<BandGroup> legend="Bands" dots choices={bandCounts(scope.flags, filter).map((one) => ({ ...one, value: one.value as BandGroup }))} onToggle={(group) => onFilter({ ...filter, bands: toggled(filter.bands, group) })} />
      </PillPanel>
    );
  }
  return (
    <PillPanel id={id} label="Kind of show" sheet={sheet} onDone={onDone}>
      <CheckList<KindKey> legend="Kinds of show" choices={kindCounts(scope.flags, filter)} onToggle={(kind) => onFilter({ ...filter, kinds: toggled(filter.kinds, kind) })} />
    </PillPanel>
  );
}

/**
 * The panel of the Venue button (HSA-676; drawing `SanFranciscoVenues`): every venue of the place
 * with its count of shows, most first, in the pick lists' own list (`PickList`), which narrows as
 * the reader types. The list shows at once, with the focus in its search box.
 */
function VenuePanel({ id, venues, sheet, onPick, onDone }: { id: string; venues: readonly PickOption[]; sheet: string | null; onPick: (href: string) => void; onDone: () => void }) {
  const searchId = `${id}-venue`;
  useEffect(() => {
    document.getElementById(searchId)?.focus();
  }, [searchId]);
  return (
    <PillPanel id={id} label={SHOW_PICK_WORDS.venue} sheet={sheet} onDone={onDone}>
      <PickList id={searchId} field={{ name: "venue", label: SHOW_PICK_WORDS.venue, find: SHOW_PICK_WORDS.findVenue(venues.length), options: venues }} onPick={onPick} />
    </PillPanel>
  );
}

/** A filter the server applied, as a pill that is on: a click anywhere on it removes the filter. No prefetch: each link is a whole list. */
function LinkPillLink({ link }: { link: LinkPill }) {
  return (
    <Link href={link.href} prefetch={false} scroll={false} aria-label={`Remove ${link.spoken}`} data-pill={link.key} className={`${PILL} ${PILL_ON} hover:bg-gold-dark`}>
      {link.label}
      <span aria-hidden="true" className="text-lead leading-none font-normal">
        ×
      </span>
    </Link>
  );
}

/**
 * The pill row (HSA-593): one slim row that finds shows, shared by every page that lists them.
 * The Dates pill comes first (HSA-672): it opens the picker of years by decade, with a box for a
 * typed date. Band and Kind of show open a panel; Has a setlist and Has a recording turn on and
 * off. Then "Clear all" (only when a filter is set) and the count. A filter the server applied (a
 * band or player, a place, a song; `links`) is a pill that is on, with its name and an × that is a
 * link to the list without it (HSA-674). A page passes the shows it filters (`scope`) and the filter, and gets each change at
 * once: no apply button. A page with no dated show has no Dates pill. A page of one band leaves out
 * the Band pill (`bands` false). One panel is open at a time (`usePanels`); Done closes it too. The
 * row scrolls sideways on a phone, over a line with the count and "Clear all", and wraps on a wider screen; the panel opens under it, inside the screen, and on a
 * phone as a bottom sheet. On the shows page (`server`, HSA-679) the row has a picker for Band or
 * player, Place and Song after Dates: each opens a list that loads its names (`PickerPanel`), a pick
 * is a link, and a picked name stays in its button with an × that removes it. The band groups'
 * button then shows only for an old address that holds one. The steps to the year before and after are in the page's header
 * (`ListHero`), not here.
 */
export function PillBar({
  scope,
  filter,
  onFilter,
  links = [],
  clearHref,
  bands = true,
  server,
  venues = [],
}: {
  scope: PillScope;
  filter: BrowserFilter;
  onFilter: (next: BrowserFilter) => void;
  links?: readonly LinkPill[];
  clearHref: string;
  bands?: boolean;
  server?: LinkFilters;
  /** A place's venues (HSA-676): the Venue button lists them, most shows first; a pick opens the venue's page (`value` is its address). */
  venues?: readonly PickOption[];
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panels = usePanels<PanelKey>(rootRef);
  const { open } = panels;
  const words = pillWords(filter);
  const shown = shownIds(scope.flags, filter).size;
  const filtered = links.length > 0 || !sameFilter(filter, NO_BROWSER_FILTER);
  // With the pickers (the shows page, HSA-679), a picked name is in its picker's button, and the
  // band groups' button shows only for an old address that holds one: Band or player picks a band.
  const pickPills = server ? links.filter((link) => (PICK_KEYS as readonly string[]).includes(link.key)) : [];
  const otherPills = links.filter((link) => !pickPills.includes(link));
  const showBands = bands && (!server || filter.bands.length > 0);
  const sheet = panels.phone ? sheetButtonWords(shown) : null;

  const opener = (key: PanelKey, on: boolean, label: string) => (
    <Pill on={on} {...panels.opener(key)}>
      {label}
      <Chevron className={on ? "" : "text-gold-darker"} />
    </Pill>
  );

  const picker = (key: PickKey) => {
    const pick = server?.picks.find((one) => one.key === key);
    const remove = pickPills.find((link) => link.key === key);
    const label = SHOW_PICK_WORDS.label[key];
    if (!pick || !remove) return <Fragment key={key}>{opener(key, false, label)}</Fragment>;
    return (
      // The name alone, as drawn; a screen reader hears what it is. On a phone it comes first in the row.
      <span key={key} className={`${PICKED} max-sm:order-first`}>
        <button type="button" {...panels.opener(key)} aria-label={`${label}: ${pick.label}`} className={PICKED_OPENER}>
          {pick.label}
          <Chevron />
        </button>
        <Link href={remove.href} prefetch={false} scroll={false} aria-label={`Remove ${remove.spoken}`} data-pill={`${key}-remove`} className={PICKED_REMOVE}>
          <span aria-hidden="true">×</span>
        </Link>
      </span>
    );
  };

  return (
    <div ref={rootRef} role="search" aria-label="Find shows" className="relative">
      <div className="flex flex-wrap items-center gap-2 py-1">
        {/* On a phone the pills are one row that scrolls sideways, with the count and "Clear all" on a line of their own under it, as drawn. */}
        <div className="flex items-center gap-2 max-sm:w-full max-sm:overflow-x-auto sm:contents">
        {(scope.span || filter.dates || filter.on) && <DatesPill words={words.dates} set={filter.dates !== null || filter.on !== null} opener={panels.opener("dates")} onClear={() => onFilter({ ...filter, dates: null, on: null })} />}
        {server && PICK_KEYS.map(picker)}
        {showBands && opener("bands", filter.bands.length > 0, words.bands)}
        {venues.length > 0 && opener("venues", false, SHOW_PICK_WORDS.venue)}
        {otherPills.map((link) => (
          <LinkPillLink key={link.key} link={link} />
        ))}
        {opener("kinds", tidyKinds(filter.kinds).length > 0, words.kinds)}
        <Pill on={filter.setlist} aria-pressed={filter.setlist} onClick={() => onFilter({ ...filter, setlist: !filter.setlist })}>
          Has a setlist
        </Pill>
        <Pill on={filter.rec} aria-pressed={filter.rec} onClick={() => onFilter({ ...filter, rec: !filter.rec })}>
          Has a recording
        </Pill>
        </div>
        {filtered && (
          // One link clears every filter. With no filter of the server's, the pills clear in place, with no page load.
          <Link
            href={clearHref}
            prefetch={false}
            scroll={false}
            onClick={(event) => {
              if (links.length > 0) return;
              event.preventDefault();
              onFilter(NO_BROWSER_FILTER);
            }}
            className={`${LINK} shrink-0 px-1 text-small max-sm:order-last max-sm:ml-auto`}
          >
            Clear all
          </Link>
        )}
        <p role="status" className="shrink-0 whitespace-nowrap text-small text-body sm:ml-auto sm:pl-2">
          {shown === 0 ? "No show matches." : shownOfWords(shown, scope.total ?? scope.flags.length)}
        </p>
      </div>
      {open && (
        <PanelBox phone={panels.phone} onShade={() => panels.close(true)}>
          {isPickKey(open) ? (
            <PickerPanel
              id={panels.panelId}
              pick={open}
              href={pickOptionsHref(open, filter, server)}
              picked={server?.picks.find((one) => one.key === open)?.value ?? null}
              sheet={sheet}
              onPick={(value) => {
                // Closed first, so Back does not come back to an open panel.
                panels.close(true);
                window.location.assign(pickHref(open, value, filter, server));
              }}
              onDone={() => panels.close(true)}
            />
          ) : open === "venues" ? (
            <VenuePanel
              id={panels.panelId}
              venues={venues}
              sheet={sheet}
              onPick={(href) => {
                // Closed first, so Back does not come back to an open panel.
                panels.close(true);
                window.location.assign(href);
              }}
              onDone={() => panels.close(true)}
            />
          ) : (
            <OpenPanel open={open} id={panels.panelId} scope={scope} filter={filter} sheet={sheet} onFilter={onFilter} onDone={() => panels.close(true)} />
          )}
        </PanelBox>
      )}
    </div>
  );
}
