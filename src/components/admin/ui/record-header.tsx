"use client";

import type { ReactNode, RefObject } from "react";
import { BackToIndex } from "@/components/admin/back-to-index";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { NeighbourLinks } from "@/components/admin/ui/neighbour-links";
import { HeaderMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { SMALL_HEADING } from "@/components/ui/styles";
import type { IndexSteps } from "@/lib/data/index-steps";

/**
 * What the one ⋯ menu of a record header offers (HSA-516), in this order: Cite the whole record,
 * Public page, History, Changes to this record, the record's own items, Merge into another, and
 * Delete in red, last. An action the record does not have is left out.
 */
export interface RecordMenu {
  /** The record in the items' words: "work", "show". */
  noun: string;
  /** Open the cite form of the whole record. */
  onCite?: () => void;
  /** The public page, which opens in a new tab, or null when readers do not see the record. */
  publicHref: string | null;
  /** Show every saved change of the record (and of its parts), with Undo. */
  onHistory?: () => void;
  /** Show the changes to the record itself, when that differs from its history (a show's parts). */
  onChanges?: () => void;
  /** The record's own items, before Merge and Delete: "Copy reference", "Open the place". */
  more?: MenuItem[];
  onMerge?: () => void;
  onDelete?: () => void;
  /** Said beside the menu: "Copied". */
  status?: ReactNode;
  disabled?: boolean;
  /** The menu's button, so a form that the menu opens gives the focus back to it. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

/** Why "Back to <list>" waits: its own words, so they never read twice beside the previous and next links' note. */
const BACK_WAITS = "Save or discard your changes before you go back.";

/** The items of the ⋯ menu, in the one order. */
export function recordMenuItems(menu: RecordMenu): MenuItem[] {
  const { noun, publicHref } = menu;
  const item = (label: string, onSelect: (() => void) | undefined): MenuItem[] => (onSelect ? [{ label, onSelect }] : []);
  return [
    ...item(`Cite the whole ${noun}…`, menu.onCite),
    // It opens in a new tab, so an open draft stays here.
    ...item("Public page", publicHref ? () => void window.open(publicHref, "_blank", "noopener") : undefined),
    ...item("History", menu.onHistory),
    ...item(`Changes to this ${noun}`, menu.onChanges),
    ...(menu.more ?? []),
    ...item(`Merge into another ${noun}…`, menu.onMerge),
    ...(menu.onDelete ? [{ label: `Delete this ${noun}…`, onSelect: menu.onDelete, danger: { icon: <TrashIcon /> } }] : []),
  ];
}

/** The previous and next links of a record header: through the index results the record was opened from. */
export interface RecordSteps extends IndexSteps {
  /** The name of the links: "Shows in this list". */
  label: string;
  /** The record in the links' names: "show", "song". */
  noun: string;
  /** Why the links wait (unsaved changes), or null when they open. */
  waits?: string | null;
  /** Said on hover after the record's name. */
  hover?: string;
  /** Called before a link opens: the show editor keeps its draft on the server. */
  onLeave?: () => void;
}

interface Props {
  /** The kind in the small line above the name: "Work · Song", "Show". */
  kind: string;
  name: string;
  /** The heading starts "Edit" for a screen reader: not on a new record, nor where the name says what the page is. */
  editing?: boolean;
  /** The band's colour classes (`bandStripeClass`), where a band is involved: a show, a band. */
  stripe?: string | null;
  /** Short facts beside the kind, made by the counting and wording modules. */
  pills?: string[];
  /** Instead of "Back to <list>": the lyric page opened from a show goes back to the show's row. */
  back?: ReactNode;
  /** Why "Back to <list>" waits (unsaved changes), when the header has no previous and next links to say it. */
  waits?: string | null;
  steps?: RecordSteps | null;
  /** Controls of the record between the name and the links: the Work / Lyrics switch, a notice. */
  tools?: ReactNode;
  menu?: RecordMenu | null;
  /** Under the header line: the jump bar of the record's sections. */
  children?: ReactNode;
  /** True: the header has its own side padding and bottom line. False in a page that has both (the show editor, the lyric page). */
  inset?: boolean;
  /** True: one line, Back and the kind before the name. The show editor keeps its height for the setlist. */
  compact?: boolean;
  /**
   * True: the name line and what is under it stay at the top while the page scrolls (the record
   * frame). The Back line scrolls away, so no content goes under the Back link.
   */
  sticky?: boolean;
}

/**
 * The one header of every record page (HSA-516): a work, a person, a band, a place, a source, a
 * show and a work's lyric page. "Back to <list>" and the kind; the name, with the band's stripe
 * where a band is involved; the record's own controls; the previous and next links through the
 * index results; and the one ⋯ menu. It draws in the page, not in the frame's header line, so its
 * links are there as soon as the page is (HSA-496).
 */
export function RecordHeader({ kind, name, editing = true, stripe, pills = [], back, waits, steps, tools, menu, children, inset = true, compact = false, sticky = false }: Props) {
  // In a page that has its own side padding, the header keeps only the room beside the stripe.
  const side = `${inset ? "px-4 sm:px-6" : "pl-3"} ${stripe ?? ""}`;
  const pad = `${inset ? "border-b border-line" : ""} ${side}`;
  const above = (
    <>
      {/* Back waits as the previous and next links do, and keeps the show's draft as they do (HSA-517). */}
      {back ?? <BackToIndex waits={(waits ?? steps?.waits) ? BACK_WAITS : null} onLeave={steps?.onLeave} />}
      <p className={SMALL_HEADING}>{kind}</p>
      {pills.length > 0 ? (
        <ul aria-label="Facts" className="flex flex-wrap gap-2">
          {pills.map((pill) => (
            <li key={pill} className="inline-flex items-center rounded-pill border border-line bg-surface px-3 py-0.5 text-small font-medium text-body">
              {pill}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
  const backLine = compact ? null : <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 bg-paper text-small ${sticky ? `pt-2 ${side}` : ""}`}>{above}</div>;
  const header = (
    <div data-record-header className={`flex flex-col gap-1 bg-paper ${compact ? "" : sticky ? "pb-2 pt-1" : "pb-2 pt-2"} ${pad} ${sticky ? "sticky top-0 z-20" : ""}`}>
      {sticky ? null : backLine}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {compact ? above : null}
        <h1 className="min-w-20 flex-1 truncate font-display text-section font-semibold text-ink" title={name}>
          {editing ? <span className="sr-only">Edit </span> : null}
          {name}
        </h1>
        {tools}
        {/* The note that the links wait wraps under them, so a narrow window never scrolls sideways. */}
        {steps ? (
          <div className="min-w-0 max-w-full">
            <NeighbourLinks label={steps.label} noun={steps.noun} previous={steps.previous} next={steps.next} waits={steps.waits ?? null} hover={steps.hover} onLeave={steps.onLeave} wordClass="split:max-xl:hidden" />
          </div>
        ) : null}
        {menu ? <HeaderMenu label={`More for this ${menu.noun}`} items={recordMenuItems(menu)} status={menu.status ?? null} disabled={menu.disabled} buttonRef={menu.buttonRef} /> : null}
      </div>
      {children}
    </div>
  );
  return sticky ? (
    <>
      {backLine}
      {header}
    </>
  ) : (
    header
  );
}
