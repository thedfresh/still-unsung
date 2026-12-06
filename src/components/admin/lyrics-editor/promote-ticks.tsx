"use client";

import { useId } from "react";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { PROMOTE_WORDS } from "@/lib/data/wording/promote";

/** Step 1 of "Make a version from these…" (HSA-376): the ticks on one version's variants, kept by the page. */
export interface PromoteTicking {
  /** The ticked variants, by ID. They are of the opened version only. */
  ticked: number[];
  toggle: (variantId: number) => void;
  clear: () => void;
  /** Open step 2 with the ticked variants. */
  start: () => void;
  /** Why "Make a version from these…" waits (unsaved changes on the page); null when it can start. */
  waits: string | null;
  /** True while step 2 is read. */
  pending: boolean;
  /** The rows that tick every ticked variant and no other, and the rows that tick only some. */
  counts: { full: number; partial: number };
  /** One plain message when the read failed; null otherwise. */
  problem: string | null;
}

/** A variant's tick box. Ticking selects it on this page only; it changes nothing. */
export function PromoteTick({ ticking, variantId, name, locked }: { ticking: PromoteTicking; variantId: number; name: string; locked: boolean }) {
  return (
    <input
      type="checkbox"
      aria-label={`Tick ${name}`}
      className={COMPACT_CHOICE_INPUT_CLASS}
      checked={ticking.ticked.includes(variantId)}
      disabled={locked}
      onChange={() => ticking.toggle(variantId)}
    />
  );
}

/** The bar over the ticked variants: the counts, "Make a version from these…" and × to clear. */
export function PromoteBar({ ticking, locked }: { ticking: PromoteTicking; locked: boolean }) {
  const waitsId = useId();
  const n = ticking.ticked.length;
  if (n === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      <div role="toolbar" aria-label="Ticked variants" className="flex flex-wrap items-center gap-2 rounded-card border-2 border-ink bg-surface px-3 py-1.5 text-small text-ink">
        <span role="status">{PROMOTE_WORDS.bar(n, ticking.counts.full, ticking.counts.partial)}</span>
        <button
          type="button"
          className={`${BUTTON_CLASS.primary} ml-auto`}
          disabled={locked || ticking.waits !== null || ticking.pending}
          aria-busy={ticking.pending || undefined}
          aria-describedby={ticking.waits ? waitsId : undefined}
          onClick={ticking.start}
        >
          {PROMOTE_WORDS.make}
        </button>
        <IconAction icon="remove" words={PROMOTE_WORDS.clearTicks(n)} disabled={locked || ticking.pending} onClick={ticking.clear} />
      </div>
      {ticking.waits ? (
        <p id={waitsId} className={HINT_CLASS}>
          {ticking.waits}
        </p>
      ) : null}
      {ticking.problem ? (
        <p role="alert" className="text-small font-semibold text-danger">
          {ticking.problem}
        </p>
      ) : null}
    </div>
  );
}
