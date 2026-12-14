"use client";

import { useEffect, useRef } from "react";
import type { DraftSet } from "@/lib/shows/draft";
import { patchSet } from "@/lib/shows/draft-ops";
import { RecordPicker } from "@/components/admin/record-picker";
import { newBandNamed } from "@/lib/records/new-records";
import { newBandsInDraft } from "@/lib/shows/draft-show";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { FIELD, INPUT, useEditor } from "./editor-context";
import { Cite } from "./cite";
import { SetLineup } from "./lineup-section";
import { RecordFooter } from "./record-footer";
import { ShowPanel } from "./show-panel";

/**
 * A part of a set that opens from the set's ⋯ under its header (HSA-503): its band and why it is
 * incomplete, its own lineup, its notes. The header stays one line, so the setlist keeps its height.
 */
export type SetPart = "band" | "lineup" | "notes";
export const SET_PARTS: readonly SetPart[] = ["band", "lineup", "notes"];

/** The ⋯ item's label, which is also the opened part's heading. */
export function partLabel(part: SetPart, n: number, lineupCount: number): string {
  if (part === "band") return `Band and why set ${n} is incomplete`;
  if (part === "lineup") return `Someone for this whole set ${n}${lineupCount > 0 ? ` (${lineupCount})` : ""}`;
  return `Notes, mentions and changes (set ${n})`;
}

/** The set's band and why it is incomplete, with their cite marks and the set's footer. */
function BandPart({ set, n }: { set: DraftSet; n: number }) {
  const { update, incompleteReasons } = useEditor();
  return (
    <>
      <RecordPicker
        kind="band"
        label={`Band of set ${n}`}
        value={set.band ? { id: set.band.id, label: set.band.label } : null}
        emptyText="Same as the show"
        onChange={(choice) => update((d) => patchSet(d, set.key, { band: choice ? { id: choice.id, label: choice.label } : null }))}
        // A band the save makes: one typed name is one band across the show, the bill and the sets.
        onNew={(name) => update((d) => patchSet(d, set.key, { band: newBandNamed(name, newBandsInDraft(d)) }))}
      />
      <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_BAND" />
      <label className={FIELD}>
        Why set {n} is incomplete
        <select
          value={set.incompleteReasonId ?? ""}
          onChange={(e) => update((d) => patchSet(d, set.key, { incompleteReasonId: e.target.value === "" ? null : Number(e.target.value) }))}
          className={INPUT}
        >
          <option value="">Not stated</option>
          {incompleteReasons.map((reason) => (
            <option key={reason.id} value={reason.id}>
              {reason.label}
            </option>
          ))}
        </select>
      </label>
      <Cite recordKey={set.key} name={`set ${n}`} aspect="SET_INCOMPLETE_REASON" />
      <RecordFooter name={`set ${n}`} value={set} onChange={(patch) => update((d) => patchSet(d, set.key, patch))} />
    </>
  );
}

/** One opened part under the set's header, with its heading and Close. Opening it moves the focus to its heading. */
export function SetPartSection({ set, n, part, lineupCount, onClose }: { set: DraftSet; n: number; part: SetPart; lineupCount: number; onClose: () => void }) {
  const { doc } = useEditor();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [part]);
  const id = `set-${set.key}-part`;
  return (
    <section aria-labelledby={id} className="mt-2 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h4 ref={heading} tabIndex={-1} id={id} className="text-small font-semibold">
          {partLabel(part, n, lineupCount)}
        </h4>
        <button type="button" className={TEXT_BUTTON_CLASS} onClick={onClose}>
          Close
        </button>
      </div>
      {part === "band" ? (
        <BandPart set={set} n={n} />
      ) : part === "lineup" ? (
        <SetLineup setKey={set.key} n={n} bandId={set.band?.id ?? doc.show.fields.bandId} />
      ) : (
        <ShowPanel recordKey={set.key} name={`set ${n}`} changesLabel="Changes to this set" />
      )}
    </section>
  );
}
