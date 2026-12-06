"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

/**
 * One set of tabs for the editors' rails: a tab list that ← and → move through, and the open
 * tab's panel. The show editor and the lyric page both use it, so the keys and the ARIA roles
 * are written once. `children` gets the open tab's key and returns its panel. The tabs hold their
 * own open tab; pass `open` and `onOpen` to let the parent hold it, so a link elsewhere can open one.
 */
export function Tabs<K extends string>({
  tabs,
  label,
  initial,
  open,
  onOpen,
  children,
}: {
  tabs: ReadonlyArray<{ key: K; label: string }>;
  label: string;
  initial: K;
  open?: K;
  onOpen?: (tab: K) => void;
  children: (tab: K) => ReactNode;
}) {
  const [own, setOwn] = useState<K>(initial);
  const tab = open ?? own;
  const setTab = (next: K) => {
    setOwn(next);
    onOpen?.(next);
  };
  const id = useId();
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const at = tabs.findIndex((t) => t.key === tab);
    const next = (at + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    setTab(tabs[next].key);
    buttons.current[next]?.focus();
  }
  return (
    <>
      <div role="tablist" aria-label={label} className="flex gap-1 border-b-2 border-line" onKeyDown={onKey}>
        {tabs.map((t, index) => (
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
        {children(tab)}
      </div>
    </>
  );
}
