import type { Strip } from "@/lib/bands/timeline";

/** True for a column whose label is shown: the first, each January, or each fifth year. */
function labelled(unit: Strip["unit"], label: string, index: number): boolean {
  if (index === 0) return true;
  return unit === "month" ? label.startsWith("Jan") : Number(label) % 5 === 0;
}

/**
 * Who was in the band over time: one row for each member with dates, one column for each month
 * (a short-lived band) or each year. The strip is drawn by the data module from the saved
 * members; the component only lays it out. Each row also says its span in words for a screen
 * reader. Scrolls sideways on a narrow screen.
 */
export function MembersStrip({ strip }: { strip: Strip }) {
  const { columns, rows, unit } = strip;
  const grid = { gridTemplateColumns: `minmax(7rem,11rem) repeat(${columns.length}, minmax(${unit === "month" ? "2.5rem" : "1.5rem"}, 1fr))` };
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={`Members over time, by ${unit}`}>
      <ol className="grid min-w-max gap-y-1" style={grid}>
        <li className="contents" aria-hidden="true">
          <span />
          {columns.map((label, index) => (
            <span key={label} className="text-label text-muted">
              {labelled(unit, label, index) ? label : ""}
            </span>
          ))}
        </li>
        {rows.map((row, index) => (
          <li key={`${row.label}-${index}`} className="contents">
            <span className="break-words pr-2 text-small">{row.label}</span>
            <span className="h-5 self-center rounded-control bg-gold-darker" style={{ gridColumn: `${row.from + 2} / ${row.to + 3}` }}>
              <span className="sr-only">
                from {row.openStart ? "before the first known date" : columns[row.from]} to {row.openEnd ? "the end of the band's shows" : columns[row.to]}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
