"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { LINK_CLASS } from "@/components/admin/ui/styles";
import type { LegacyPart } from "@/lib/shows/legacy-view";
import { LegacyPanel } from "./legacy-panel";

const TABS = [
  { key: "old", label: "Old site" },
  { key: "public", label: "Public page" },
  { key: "stored", label: "Stored facts" },
] as const;
type Tab = (typeof TABS)[number]["key"];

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

/**
 * The right rail of the show editor: tabs for the old site's data (read-only) and the public
 * page. ← and → move between the tabs.
 */
export function EditorRail({ legacy, publicHref, stored }: { legacy: LegacyPart[] | null; publicHref: string | null; stored: ReactNode }) {
  const [tab, setTab] = useState<Tab>("old");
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
        {tab === "old" ? <LegacyPanel parts={legacy} /> : tab === "public" ? <PublicTab href={publicHref} /> : <StoredTab>{stored}</StoredTab>}
      </div>
    </div>
  );
}
