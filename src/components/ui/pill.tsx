import type { ReactNode } from "react";

const PILL = "inline-flex items-center rounded-full border bg-paper px-3 py-1 text-small font-medium text-body";

/**
 * A pill (round 3): one short fact in a rounded box, such as "24 songs and a fragment". With
 * `band`, its edge is the band's bar colour instead of the grey line.
 */
export function Pill({ band = false, children }: { band?: boolean; children: ReactNode }) {
  return <span className={`${PILL} ${band ? "border-band-bar" : "border-line"}`}>{children}</span>;
}

/** A row of pills that wraps: a list, so a screen reader counts the facts. */
export function PillList({ label, items }: { label?: string; items: readonly { key: string; content: ReactNode; band?: boolean }[] }) {
  if (items.length === 0) return null;
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li key={item.key} className="flex">
          <Pill band={item.band}>{item.content}</Pill>
        </li>
      ))}
    </ul>
  );
}
