import Link from "next/link";
import type { BandChip } from "@/lib/data/public/show-list-types";

/** The address of a view with one band group chosen, or none (`group` null). */
function chipHref(path: string, group: string | null): string {
  return group === null ? path : `${path}?band=${group}`;
}

/**
 * The six band-group chips as plain links (P2, P3): "All" and one chip per group, each with the
 * number of shows it lists. The chosen one is marked with `aria-current`, never by colour alone.
 * With `onlyWithShows` (the year page), a group with no show in view has no chip, unless chosen.
 * Each link goes to `path` with `?band=<group>`, so every view is an address.
 */
export function BandChips({ chips, allCount, path, onlyWithShows = false }: { chips: BandChip[]; allCount: number; path: string; onlyWithShows?: boolean }) {
  const chosen = chips.find((chip) => chip.chosen)?.value ?? null;
  const item = (value: string | null, label: string, count: number) => (
    <li key={value ?? "all"}>
      <Link
        href={chipHref(path, value)}
        aria-current={chosen === value ? "true" : undefined}
        className={`inline-flex min-h-11 items-center rounded-control border px-3 ${chosen === value ? "border-ink bg-band-bg font-semibold text-ink" : "border-line text-gold-darker underline"}`}
      >
        {label} ({count})
      </Link>
    </li>
  );
  return (
    <nav aria-label="Band groups">
      <ul className="flex flex-wrap gap-2">
        {item(null, "All bands", allCount)}
        {chips.filter((chip) => !onlyWithShows || chip.count > 0 || chip.chosen).map((chip) => item(chip.value, chip.label, chip.count))}
      </ul>
    </nav>
  );
}
