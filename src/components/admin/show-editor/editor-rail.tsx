"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { BUTTON_CLASS, LINK_CLASS } from "@/components/admin/ui/styles";
import type { LegacyPart } from "@/lib/shows/legacy-view";
import { LegacyPanel } from "./legacy-panel";

/** The id of the rail's column, for the top bar's button that opens it as a drawer (HSA-362). */
export const RAIL_ID = "show-editor-rail";

const TABS = [
  { key: "old", label: "Old site" },
  { key: "public", label: "Public page" },
  { key: "history", label: "History" },
  { key: "stored", label: "Stored facts" },
] as const;
export type RailTab = (typeof TABS)[number]["key"];

/** The "Public page" tab: a link and a short note. */
function PublicTab({ href }: { href: string | null }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Public page</h2>
      {href ? (
        <a href={href} target="_blank" rel="noopener" className={LINK_CLASS}>
          Open the public page <span aria-hidden="true">↗</span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <p>This show has no public page.</p>
      )}
      <p className="text-small">The public page shows the stored show. Your draft shows there only after you save it.</p>
    </div>
  );
}

/** The "Stored facts" tab: the read-only review of the show as stored. */
function StoredTab({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Facts kept elsewhere</h2>
      {children}
    </div>
  );
}

interface RailProps {
  /** The open tab. The editor holds it, so a "Changes to this …" link can open the History tab. */
  tab: RailTab;
  onTab: (tab: RailTab) => void;
  /** The History tab's body (HSA-357). */
  history: ReactNode;
  legacy: LegacyPart[] | null;
  publicHref: string | null;
  stored: ReactNode;
  /** Close the rail's drawer (900 to 1279 px). Null when the drawer is closed. */
  onClose: (() => void) | null;
}

/**
 * The right rail of the show editor: tabs for the old site's data (read-only), the public page,
 * the history of saved changes (HSA-357) and the stored facts. ← and → move between the tabs. As
 * a drawer, it ends with a Close button.
 */
export function EditorRail({ tab, onTab: setTab, history, legacy, publicHref, stored, onClose }: RailProps) {
  const id = useId();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const at = TABS.findIndex((t) => t.key === tab);
    const next = (at + (event.key === "ArrowRight" ? 1 : -1) + TABS.length) % TABS.length;
    setTab(TABS[next].key);
    buttons.current[next]?.focus();
  }
  return (
    <div className="flex flex-col gap-3">
      {onClose ? (
        <button type="button" className={`${BUTTON_CLASS.quiet} self-end xl:hidden`} onClick={onClose}>
          Close<span className="sr-only"> the old site, public page, history and stored facts</span>
        </button>
      ) : null}
      <div role="tablist" aria-label="Beside the show" className="flex gap-1 border-b-2 border-line" onKeyDown={onKey}>
        {TABS.map((t, index) => (
          <button
            key={t.key}
            ref={(el) => {
              buttons.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`${id}-${t.key}-tab`}
            aria-selected={tab === t.key}
            aria-controls={tab === t.key ? `${id}-${t.key}-panel` : undefined}
            tabIndex={tab === t.key ? 0 : -1}
            className={`-mb-0.5 min-h-11 border-b-2 px-3 text-small font-semibold ${tab === t.key ? "border-gold-darker text-ink" : "border-transparent text-muted hover:text-ink"}`}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-${tab}-panel`} aria-labelledby={`${id}-${tab}-tab`} tabIndex={0}>
        {tab === "old" ? <LegacyPanel parts={legacy} /> : tab === "public" ? <PublicTab href={publicHref} /> : tab === "history" ? history : <StoredTab>{stored}</StoredTab>}
      </div>
    </div>
  );
}
