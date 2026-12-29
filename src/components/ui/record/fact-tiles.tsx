import type { ReactNode } from "react";

/** One key fact of a record: a short label, the value, and an optional small note after it. */
export interface FactTile {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}

/**
 * The key facts of a record page (HSA-663): one row of figures in the tinted header, each with a
 * small label under it, and no boxes. The row wraps on a phone. It stays a `<dl>`: the label is
 * the `<dt>` and comes first for a screen reader; `flex-col-reverse` draws it under the figure.
 * The text is the ink and the body grey, which reach 4.5:1 on every band tint. The values come from
 * the counting module; the row only shows them.
 */
export function FactTiles({ tiles }: { tiles: readonly FactTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <dl className="flex flex-wrap gap-x-10 gap-y-3 sm:gap-x-14" data-key-facts>
      {tiles.map((tile) => (
        <div key={tile.label} className="flex min-w-0 flex-col-reverse justify-end gap-0.5">
          <dt className="text-small text-body">
            {tile.label}
            {tile.note && <span>, {tile.note}</span>}
          </dt>
          <dd className="break-words font-display text-lead font-semibold text-ink sm:text-2xl [&_a]:font-semibold">{tile.value}</dd>
        </div>
      ))}
    </dl>
  );
}
