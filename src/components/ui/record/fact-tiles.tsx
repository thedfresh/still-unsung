import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { SMALL_HEADING } from "@/components/ui/styles";

/** One key fact of a record: a short label, the value, and an optional small note after it. */
export interface FactTile {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}

/**
 * The facts row of a record page (round 3): a row of stat tiles under the header, four across on a
 * wide screen, two on a phone. The value is a heading-like figure in the serif; the label and the
 * note stay in the sans. The values come from the counting module; the tiles only show them.
 */
export function FactTiles({ tiles }: { tiles: readonly FactTile[] }) {
  if (tiles.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((tile) => (
        <Card key={tile.label} className="flex min-w-0 flex-col gap-1">
          <dt className={SMALL_HEADING}>{tile.label}</dt>
          <dd className="break-words">
            <span className="font-display text-lead font-semibold text-ink sm:text-2xl">{tile.value}</span>
            {tile.note && <span className="text-small text-muted"> {tile.note}</span>}
          </dd>
        </Card>
      ))}
    </dl>
  );
}
