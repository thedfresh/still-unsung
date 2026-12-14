"use client";

import { useState } from "react";
import { Part } from "@/components/admin/ui/gallery-part";
import {
  ADMIN_CARD_CLASS,
  CARD_HEADING_CLASS,
  CHANGED_ROW_CLASS,
  FILTER_CHIP_CLASS,
  INNER_CARD_CLASS,
  PANEL_GROUND_CLASS,
  SELECTED_ROW_CLASS,
  TOGGLE_CHIP_CLASS,
} from "@/components/admin/ui/styles";
import { groupThemeClass } from "@/lib/band-theme";
import { KIND_ROLES } from "@/lib/colour-roles";

/** Filter chips (40 px) and toggle chips (36 px), each pressed or not. Click one to change it. */
function ChipsPart() {
  const [filters, setFilters] = useState<Record<string, boolean>>({ "1978": true, Comfort: true, "Words not done": false, "No source": false });
  const [toggles, setToggles] = useState<Record<string, boolean>>({ "Cut at the start": true, "Cut at the end": false, Gaps: false });
  return (
    <Part id="chips" title="Filter chips and toggle chips">
      <p>A filter chip of an index is a 40 px pill: white with a small lift when set, a dashed outline when not.</p>
      <div role="group" aria-label="Sample filters" className={`flex flex-wrap gap-2 rounded-admin-card bg-ground p-3`}>
        {Object.entries(filters).map(([name, on]) => (
          <button key={name} type="button" aria-pressed={on} className={FILTER_CHIP_CLASS} onClick={() => setFilters((all) => ({ ...all, [name]: !on }))}>
            {name}
          </button>
        ))}
      </div>
      <p>A toggle chip in a card is a 36 px pill: filled with the doubt tint and a ✓ when on.</p>
      <div role="group" aria-label="Sample toggles" className="flex flex-wrap gap-2">
        {Object.entries(toggles).map(([name, on]) => (
          <button key={name} type="button" aria-pressed={on} className={TOGGLE_CHIP_CLASS} onClick={() => setToggles((all) => ({ ...all, [name]: !on }))}>
            {on ? `${name} ✓` : name}
          </button>
        ))}
      </div>
    </Part>
  );
}

/** The cards: a list card and a panel card on the sand ground, and one inner card per heading tint. */
function CardsPart() {
  return (
    <Part id="warm-cards" title="Cards and heading tints">
      <p>White cards sit on the sand ground. A panel holds inner cards on its own ground; each inner card has a tinted heading by kind of information.</p>
      <div className="flex flex-col gap-3 rounded-admin-card bg-ground p-3 md:flex-row">
        <div className={`${ADMIN_CARD_CLASS} p-4 md:w-60 md:shrink-0`}>
          <p className="font-semibold">A list card</p>
          <p className="text-small text-muted">12 px corners and the soft shadow.</p>
        </div>
        <div className={`${ADMIN_CARD_CLASS} flex-1`}>
          <p className="border-b border-hairline px-4 py-3 font-semibold">A panel card</p>
          <ul className={`grid gap-3 p-4 sm:grid-cols-2 ${PANEL_GROUND_CLASS}`}>
            {KIND_ROLES.map((role) => (
              <li key={role.token} className={INNER_CARD_CLASS}>
                <h3 className={CARD_HEADING_CLASS[role.token]}>{role.heading}</h3>
                <p className="text-small text-body">For {role.means}.</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Part>
  );
}

const ROWS = ["First sample song", "Second sample song", "Third sample song"];

/** A list's rows in their states: the selected row in the band's tint, a changed row in green. */
function RowStatesPart() {
  const [selected, setSelected] = useState(0);
  return (
    <Part id="row-states" title="Selected and changed rows">
      <p>The selected row takes the band&apos;s tint with a ring inside it, never an outline. A changed row is green, with a word, until it is saved.</p>
      <ul aria-label="Sample setlist" className={`${groupThemeClass("comfort")} ${ADMIN_CARD_CLASS} flex max-w-md flex-col gap-0.5 p-2`}>
        {ROWS.map((title, index) => (
          <li key={title}>
            <button
              type="button"
              aria-current={index === selected || undefined}
              className={`flex min-h-9 w-full items-center gap-2 rounded-button px-2.5 text-left ${index === selected ? SELECTED_ROW_CLASS : "hover:bg-panel"}`}
              onClick={() => setSelected(index)}
            >
              {title}
            </button>
          </li>
        ))}
        <li className={`flex min-h-9 items-center justify-between gap-2 rounded-button px-2.5 ${CHANGED_ROW_CLASS}`}>
          <span>Fourth sample song</span>
          <span className="text-small font-semibold">Changed</span>
        </li>
      </ul>
    </Part>
  );
}

/** The parts of the admin's "warm cards" look (HSA-525). */
export function WarmCardsPart() {
  return (
    <>
      <CardsPart />
      <ChipsPart />
      <RowStatesPart />
    </>
  );
}
