"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import type { ReactNode } from "react";
import { CitingProvider, CitingSwap } from "@/components/admin/citations/cite-panel";
import { NeighbourLinks } from "@/components/admin/ui/neighbour-links";
import { HeaderMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { ADMIN_CARD_CLASS, CARD_HEADING_CLASS, INNER_CARD_CLASS, PANEL_GROUND_CLASS, SELECTED_ROW_CLASS, type CardKind } from "@/components/admin/ui/styles";
import { recordMenuItems, type RecordMenu, type RecordSteps } from "@/components/admin/ui/record-header";

/**
 * The colour of the list card's header (HSA-527): the band's theme class for a show or a band
 * (`bandThemeClass`), Hunter's gold for a song, or the sand "facts" tint for a person, a place or
 * a source.
 */
export type ShellTone = { band: string } | "gold" | "facts";

/** The header classes of a tone. The band and gold tones read the band tokens; `:root` holds Hunter's gold. */
function toneClasses(tone: ShellTone): { theme: string; header: string; kindInk: string } {
  if (tone === "facts") return { theme: "", header: "border-t-[6px] border-kind-facts bg-kind-facts-tint", kindInk: "text-kind-facts" };
  return { theme: tone === "gold" ? "" : tone.band, header: "border-t-[6px] border-band-bar bg-band-bg", kindInk: "text-band-ink" };
}

export interface ShellList {
  /** The kind line above the name: "Person", "Song · by Robert Hunter", "Band". */
  kind: string;
  name: string;
  /** One line under the name: the record's short facts, made by the counting and wording modules. */
  summary: string;
  tone: ShellTone;
  /** A line above the kind: "Back to People". */
  back?: ReactNode;
  /**
   * The "About this …" row: its noun ("person") and the record's own page. With `onSelect` (the
   * show, HSA-533) the row is a button: the list's other rows open in the same panel, and a tap
   * on the About row brings the record's own facts back.
   */
  /** `waits`: the reason the link to the record's page waits (unsaved changes); it is not a link then. */
  about: { noun: string; href: string; note?: string; onSelect?: () => void; waits?: string | null };
  /** True while the panel shows the record's own facts: the About row is the selected row. */
  aboutSelected: boolean;
  /** The screen's own list, under the About row. Empty until a later ticket gives the screen one. */
  children?: ReactNode;
  /**
   * The record's own save bar, at the list card's foot, while a row's panel takes the panel and
   * the record has unsaved changes (a song with a performance open, HSA-535).
   */
  foot?: ReactNode;
  /** The list card's width class. Default 440 px; 400 px for people, bands and places. */
  width?: "narrow" | "wide";
}

export interface ShellPanel {
  /** The small line above the name: "About this person". */
  context: string;
  name: string;
  /** The heading starts "Edit" for a screen reader. */
  editing?: boolean;
  steps?: RecordSteps | null;
  /** Controls between the name and the links: the Work / Lyrics switch. */
  tools?: ReactNode;
  /** One line under the name: a performance's date and place, with "open the show" (HSA-535). */
  line?: ReactNode;
  menu?: RecordMenu | null;
  /** The cards of the panel, on the panel ground. */
  children: ReactNode;
  /** The save bar, at the panel's foot. */
  foot?: ReactNode;
  /** A drawer that lies over the panel's body, under its header: the show's History (HSA-533). */
  overlay?: ReactNode;
}

const LIST_WIDTH = { wide: "split:w-[27.5rem]", narrow: "split:w-[25rem]" } as const;

/** The id of the panel's scrolling body: a jump to a card scrolls it, not the page. */
export const PANEL_BODY_ID = "record-panel-body";

/**
 * The one shell of every record screen (HSA-527): a list card on the left and a detail panel on
 * the right. The list card has a filled header (kind, name, a one-line summary) in the record's
 * colour, the "About this …" row, and the screen's list, which scrolls inside the card. The panel
 * has a header (a context line, the name, ‹ Previous / Next ›, the one ⋯ menu), a body of cards on
 * the panel ground, and the save bar as its foot. The body scrolls; the header and the foot stay.
 * Under 900 px the two cards stack and the page scrolls.
 */
export function RecordShell({ list, panel, ownPanel }: { list: ShellList; panel: ShellPanel; ownPanel?: ReactNode }) {
  const tone = toneClasses(list.tone);
  return (
    // The cite form takes the panel (HSA-539), from a fact in the panel or a row of the list.
    <CitingProvider noun={list.about.noun}>
    <div data-record-shell className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-3 split:flex-row split:gap-3 split:overflow-hidden split:p-0">
      <section aria-label={`${list.kind}: ${list.name}`} className={`${ADMIN_CARD_CLASS} ${tone.theme} flex shrink-0 flex-col ${LIST_WIDTH[list.width ?? "wide"]}`}>
        <div data-list-header className={`flex flex-col gap-0.5 px-4 pb-3 pt-3 ${tone.header}`}>
          {list.back ? <div className="text-small">{list.back}</div> : null}
          <p className={`text-small font-semibold ${tone.kindInk}`}>{list.kind}</p>
          <p className="break-words text-2xl font-bold text-ink">{list.name}</p>
          {list.summary ? <p className="text-small text-ground-muted">{list.summary}</p> : null}
        </div>
        <div className="flex min-h-0 flex-1 flex-col split:overflow-y-auto">
          <AboutRow list={list} />
          {list.children}
        </div>
        {list.foot ? <div className="rounded-b-admin-card border-t border-hairline bg-editing px-4 py-2">{list.foot}</div> : null}
      </section>
      {/* A row of the list may bring a panel of its own: a song's performance opens the show's segment panel (HSA-535). */}
      {ownPanel ?? <ShellPanelSection panel={panel} />}
    </div>
    </CitingProvider>
  );
}

/**
 * The detail panel of the record shell: the header, the cards on the panel ground, and the foot.
 * A panel that brings its own draft (a song's performance, HSA-535) draws itself with it.
 */
export function ShellPanelSection({ panel }: { panel: ShellPanel }) {
  return (
    <CitingProvider noun="record">
    <section id="record-panel" aria-labelledby="record-panel-name" className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-admin-card bg-editing shadow-soft">
      {/* While a cite form is open, it takes the place of the header, the cards and the save bar (HSA-539); they stay mounted. */}
      <CitingSwap>
      <div data-record-header className="flex flex-col gap-0.5 border-b border-hairline px-5 pb-3 pt-3">
        <p className="text-small text-ground-muted">{panel.context}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 id="record-panel-name" className="min-w-20 flex-1 truncate text-2xl font-bold text-ink" title={panel.name}>
            {panel.editing === false ? null : <span className="sr-only">Edit </span>}
            {panel.name}
          </h1>
          {panel.tools}
          {/* The note that the links wait wraps under them, so a narrow panel never scrolls sideways. */}
          {panel.steps ? (
            <div className="min-w-0 max-w-full">
              <NeighbourLinks label={panel.steps.label} noun={panel.steps.noun} previous={panel.steps.previous} next={panel.steps.next} waits={panel.steps.waits ?? null} hover={panel.steps.hover} onLeave={panel.steps.onLeave} wordClass="split:max-xl:hidden" />
            </div>
          ) : null}
          {panel.menu ? <PanelMenu menu={panel.menu} /> : null}
        </div>
        {panel.line ? <div className="text-small text-ground-muted">{panel.line}</div> : null}
      </div>
      {/* The drawer (`overlay`) is placed in the body's box: under the header and above the save bar (HSA-541). */}
      <div data-panel-body-box className="relative flex min-h-0 flex-1 flex-col">
        <div id={PANEL_BODY_ID} className={`@container flex min-h-0 flex-1 flex-col gap-3 px-5 py-4 split:overflow-y-auto ${PANEL_GROUND_CLASS}`}>
          {panel.children}
        </div>
        {panel.overlay}
      </div>
      {panel.foot ? <div className="rounded-b-admin-card border-t border-hairline bg-editing px-5 py-2">{panel.foot}</div> : null}
      </CitingSwap>
    </section>
    </CitingProvider>
  );
}

/** The "About this …" row: a link to the record's page, or a button when the screen's list opens rows in the panel. */
function AboutRow({ list }: { list: ShellList }) {
  const { about, aboutSelected } = list;
  const className = `m-2 flex min-h-10 items-center gap-2 rounded-button px-3 text-left font-semibold text-ink ${aboutSelected ? SELECTED_ROW_CLASS : "hover:bg-panel"}`;
  const words = (
    <>
      <span className="flex-1">About this {about.noun}</span>
      {about.note ? <span className="text-small font-medium text-ground-muted">{about.note}</span> : null}
    </>
  );
  if (about.onSelect) {
    return (
      <button type="button" data-about-row="" aria-current={aboutSelected ? "true" : undefined} className={className} onClick={about.onSelect}>
        {words}
      </button>
    );
  }
  // A link to another page waits while the draft has unsaved changes, as Back does (HSA-541).
  if (about.waits) {
    return (
      <span role="link" aria-disabled="true" data-about-row="" title={about.waits} className={`${className} text-muted`}>
        {words}
        <span className="sr-only">. {about.waits}</span>
      </span>
    );
  }
  return (
    <AdminLink href={about.href} data-about-row="" aria-current={aboutSelected ? "page" : undefined} className={className}>
      {words}
    </AdminLink>
  );
}

function PanelMenu({ menu }: { menu: RecordMenu }) {
  const items: MenuItem[] = recordMenuItems(menu);
  return <HeaderMenu label={`More for this ${menu.noun}`} items={items} status={menu.status ?? null} disabled={menu.disabled} buttonRef={menu.buttonRef} />;
}

/** The grid of a panel's cards: one column, and two where the panel has room. A `wide` card takes both. */
export function CardGrid({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-1 items-start gap-3 @3xl:grid-cols-2">{children}</div>;
}

/**
 * Small cards side by side under a large one (HSA-536: Names, Notes and Sources under the page
 * text): three columns where the panel has room, one under that. It takes the grid's whole width.
 */
export function CardRow({ children }: { children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-1 items-start gap-3 @3xl:col-span-2 @2xl:grid-cols-3">{children}</div>;
}

interface CardProps {
  /** The id of the card's heading; the card is named by it. */
  id: string;
  title: string;
  /** The tint of the heading strip, by kind of information (HSA-525). Default: facts. */
  kind?: CardKind;
  /** A short note at the right of the strip: "Public", "3 names". */
  note?: ReactNode;
  /** True: the card takes the whole width of the grid (a list, page text). */
  wide?: boolean;
  children: ReactNode;
}

/**
 * One open card of a detail panel (HSA-527): a tinted heading strip, then the fields, each under
 * its label. It replaces the closed groups and their one-line summaries.
 */
export function Card({ id, title, kind = "facts", note, wide = false, children }: CardProps) {
  return (
    <section aria-labelledby={id} data-section={id} data-card={kind} className={`${INNER_CARD_CLASS} flex scroll-mt-4 flex-col ${wide ? "@3xl:col-span-2" : ""}`}>
      <HeadingStrip id={id} title={title} note={note} className={CARD_HEADING_CLASS[kind]} />
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
    </section>
  );
}

/**
 * The heading strip of a card, or of a group in a list card (the lyric page's versions, HSA-540):
 * the title, and a short note at the right. The colour classes are the caller's.
 */
export function HeadingStrip({ id, title, note, className }: { id: string; title: string; note?: ReactNode; className: string }) {
  return (
    <div className={`${className} flex flex-wrap items-baseline justify-between gap-x-3`}>
      {/* It takes the focus from a script: a row's tag opens the segment panel at its card. */}
      <h2 id={id} tabIndex={-1} className="m-0 text-small font-bold focus:outline-none">
        {title}
      </h2>
      {note ? <span className="font-medium">{note}</span> : null}
    </div>
  );
}
