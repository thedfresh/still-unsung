"use client";

import { AdminLink } from "@/components/admin/ui/admin-link";
import { useRouter } from "next/navigation";
import type React from "react";
import { OptionList } from "@/components/admin/ui/choice-select";
import { FILTER_CHIP_CLASS } from "@/components/admin/ui/styles";

/**
 * The line above an index grid (HSA-530): the index's title, its filter chips, and at the right
 * the count and the order ("12 shows · oldest first"). Every chip is a 40 px pill and goes to an
 * address, so the filters stay in it.
 *
 * - A choice chip (the year): white and raised, a list of choices.
 * - A filter in force: its tint, with ✕ that clears it. A choice with a tint and `clearHref` (the
 *   year, the band) becomes one when a value is chosen.
 * - A filter not in force: a dashed outline. A `dashed` choice (the band) is one too until a value
 *   is chosen.
 */

interface ChoiceChip {
  kind: "choice";
  key: string;
  /** The chip's name for a screen reader: "Year". */
  label: string;
  value: string;
  options: ReadonlyArray<{ value: string; label: string; href: string }>;
  /** With a value chosen, show it as a filter in force in this tint, with ✕ to `clearHref`. */
  tint?: string;
  clearHref?: string;
  /** Draw the chip as a filter not in force (a dashed outline) until a value is chosen; else raised. */
  dashed?: boolean;
}

interface ToggleChip {
  kind: "toggle";
  key: string;
  label: string;
  on: boolean;
  /** Where the chip goes: the list with the filter set, or, when on, cleared. */
  href: string;
  /** The classes of the filter in force: its border, tint and ink. */
  tint: string;
}

export type FilterChip = ChoiceChip | ToggleChip;

const PILL = "inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-small no-underline";
const ACTIVE_CLASS = `${PILL} border font-semibold`;
const RAISED_CLASS = `${PILL} cursor-pointer appearance-none border-0 bg-paper pr-8 font-semibold text-ink shadow-lift`;

/** Where a chip goes: in the page (`navigate`, the grid filters in the browser, HSA-548), else a new address. */
type Navigate = ((href: string) => void) | undefined;

/** A link of a chip: with `navigate`, a tap stays in the page; the address works with no JavaScript. */
function ChipLink({ href, navigate, ...props }: Omit<React.ComponentProps<typeof AdminLink>, "href" | "onClick"> & { href: string; navigate: Navigate }) {
  return (
    <AdminLink
      href={href}
      onClick={(event) => {
        if (!navigate) return;
        event.preventDefault();
        navigate(href);
      }}
      {...props}
    />
  );
}

/** A filter in force: its words in its tint, and ✕ that clears it. */
function ActiveChip({ label, href, tint, navigate }: { label: string; href: string; tint: string; navigate: Navigate }) {
  return (
    <ChipLink href={href} navigate={navigate} aria-label={`Clear the filter: ${label}`} className={`${ACTIVE_CLASS} ${tint}`}>
      {label}
      <span aria-hidden="true">✕</span>
    </ChipLink>
  );
}

/** A choice chip: a select that looks like a raised pill; a choice opens the list it names. */
function Choice({ chip, navigate }: { chip: ChoiceChip; navigate: Navigate }) {
  const router = useRouter();
  const chosen = chip.options.find((option) => option.value === chip.value);
  if (chip.tint && chip.clearHref && chip.value !== "" && chosen) return <ActiveChip label={chosen.label} href={chip.clearHref} tint={chip.tint} navigate={navigate} />;
  const dashed = chip.dashed === true;
  return (
    <span className="relative inline-flex">
      <select
        aria-label={chip.label}
        value={chip.value}
        onChange={(event) => {
          const option = chip.options.find((item) => item.value === event.target.value);
          if (option && navigate) navigate(option.href);
          else if (option) router.push(option.href, { scroll: false });
        }}
        className={dashed ? `${FILTER_CHIP_CLASS} cursor-pointer appearance-none pr-8` : RAISED_CLASS}
      >
        <OptionList options={chip.options} />
      </select>
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-small">
        ▾
      </span>
    </span>
  );
}

/** `navigate`: open a chip's address in the page (the grid's state, HSA-548); without it a chip loads its address. */
export function FilterChips({ title, chips, summary, navigate }: { title: string; chips: readonly FilterChip[]; summary: string; navigate?: (href: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h1 className="mr-2.5 text-[1.375rem] leading-7 font-bold text-ink">{title}</h1>
      <ul aria-label="Filters" className="flex flex-wrap items-center gap-2">
        {chips.map((chip) => (
          <li key={chip.key}>
            {chip.kind === "choice" ? (
              <Choice chip={chip} navigate={navigate} />
            ) : chip.on ? (
              <ActiveChip label={chip.label} href={chip.href} tint={chip.tint} navigate={navigate} />
            ) : (
              <ChipLink href={chip.href} navigate={navigate} className={`${FILTER_CHIP_CLASS} no-underline`}>
                {chip.label}
              </ChipLink>
            )}
          </li>
        ))}
      </ul>
      <span className="flex-1" />
      <p role="status" className="text-small text-ground-muted">
        {summary}
      </p>
    </div>
  );
}
