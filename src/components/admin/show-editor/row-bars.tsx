"use client";

import { useState } from "react";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { canJoinAbove, joinRun, liveSets, moveTogether, moveToNewSet, nextSetTypeId, relocate, splitRun, stepRows, ticksTogether, type DeletedRun } from "@/lib/shows/draft-moves";
import { BulkCite, BulkLineup } from "./bulk-panels";
import { BUTTON, SECTION_CARD, useEditor } from "./editor-context";
import { RowMenu } from "@/components/admin/ui/row-menu";
import { plural, stripUndoId, useRowTools } from "./row-tools";

/**
 * The question before a set delete (HSA-356): it lists what goes, in the same save. When a set is
 * above, it offers to join the set with it instead, so the rows stay.
 */
export function DeleteConfirm({ setKey }: { setKey: string }) {
  const { asking, confirm, joinInstead, cancel } = useRowTools();
  const { doc, pending } = useEditor();
  if (!asking || asking.setKey !== setKey) return null;
  return (
    <div role="alertdialog" aria-label="Confirm the delete" className="flex w-full flex-col gap-2 rounded-card border-2 border-danger bg-paper p-3">
      <p className="font-semibold">
        Delete this set with its {plural(asking.rows, "row", "rows")}?
        {asking.attached.length > 0 ? ` These go with them, in the same save: ${asking.attached.join(", ")}.` : " Nothing else goes with them."}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={confirm}>
          Delete the set
        </button>
        {canJoinAbove(doc, setKey) ? (
          <button type="button" disabled={pending} className={BUTTON} onClick={joinInstead}>
            Join with the set above instead
          </button>
        ) : null}
        <button type="button" className={BUTTON} onClick={cancel}>
          Keep
        </button>
      </div>
    </div>
  );
}

/** A button small enough for the 36 px line of a strip. */
const STRIP_BUTTON = "inline-flex h-7 shrink-0 items-center rounded-control border border-ink bg-paper px-2 text-small font-semibold text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60";

/**
 * The strip that takes the place of deleted rows (HSA-356): what went, what went with it, and
 * Undo. One deleted row: "Deleted: 14 · Lady With A Fan, with 1 note · Undo". Rows deleted together
 * that sit next to each other share one strip with "Undo all". The strip stays until the draft
 * saves or is discarded.
 */
export function DeletedStrip({ run }: { run: DeletedRun }) {
  const { restore } = useRowTools();
  const { pending } = useEditor();
  const names = run.items.map((item) => item.number ? `${item.number} · ${item.title}` : item.title);
  const head = run.items.length === 1 ? `Deleted: ${names[0]}` : `Deleted ${plural(run.items.length, "row", "rows")}: ${names.join(", ")}`;
  const tail = run.attached.length > 0 ? `, with ${run.attached.join(", ")}` : "";
  const what = names.join(", ");
  const undo = run.items.length === 1 ? "Undo" : "Undo all";
  return (
    <li id={`segment-${run.items[0].key}`} className="list-none">
      <div role="group" aria-label={`Deleted ${what}`} className="flex h-9 items-center gap-2 rounded-card border border-line border-l-4 border-l-danger bg-surface pr-1 pl-2 text-small">
        <span className="min-w-0 flex-1 truncate" title={`${head}${tail}`}>
          <strong>{head}</strong>
          {tail}
        </span>
        <button
          type="button"
          id={stripUndoId(run.items[0].key)}
          disabled={pending}
          className={STRIP_BUTTON}
          aria-label={`${undo} the delete of ${what}`}
          onClick={() => restore(run.items.map((item) => item.key))}
        >
          {undo}
        </button>
      </div>
    </li>
  );
}

/** The line after a set delete. Undo brings back the set, its rows and everything that hung from them. */
export function UndoLine() {
  const { undo } = useRowTools();
  if (!undo) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-card border-2 border-ink bg-paper p-3">
      <span>{undo.text}</span>
      <button type="button" className={BUTTON} onClick={undo.run}>
        Undo
      </button>
    </div>
  );
}

/**
 * The bar for the ticked rows: Up, Down, Join into a run, Split run, Move to, Lineup, Cite ticked,
 * Delete and × "Clear the ticks" (HSA-359, HSA-364). When the ticked rows are not next to each other, Join is off and
 * "Move ticked together" comes first. Each action is one step of the draft, with one Undo.
 */
export function SelectionBar() {
  const { doc, update, setTypes, pending } = useEditor();
  const { selected, clear, remove, bulk } = useRowTools();
  const [panel, setPanel] = useState<"lineup" | "cite" | null>(null);
  if (selected.size === 0) {
    // Nothing is ticked: forget the open panel, so it does not reopen at the next tick.
    if (panel !== null) setPanel(null);
    return null;
  }
  const keys = [...selected];
  const count = plural(selected.size, "row", "rows");
  const together = ticksTogether(doc, keys);
  const toggle = (which: "lineup" | "cite") => setPanel(panel === which ? null : which);
  const typeName = (id: number) => setTypes.find((t) => t.id === id)?.label ?? "";
  const items = [
    ...liveSets(doc).map((set, index) => ({
      label: `Set ${index + 1}: ${typeName(set.setTypeId)}`,
      onSelect: () => update((d) => relocate(d, keys, { setKey: set.key, at: { kind: "end" } })),
    })),
    { label: "A new set", onSelect: () => update((d) => moveToNewSet(d, keys, nextSetTypeId(setTypes, liveSets(d).at(-1)?.setTypeId))) },
  ];
  return (
    <>
      <div role="region" aria-label="Ticked rows" className={`${SECTION_CARD} sticky top-0 z-20 flex flex-wrap items-center gap-2`}>
        <span className="font-semibold">{count} ticked</span>
        <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => stepRows(d, keys, -1))}>
          Up
        </button>
        <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => stepRows(d, keys, 1))}>
          Down
        </button>
        {!together && selected.size > 1 ? (
          <button type="button" disabled={pending} className={BUTTON} onClick={() => bulk(`Moved ${count} together.`, (d) => moveTogether(d, keys))}>
            Move ticked together
          </button>
        ) : null}
        <button
          type="button"
          disabled={pending || !together || selected.size < 2}
          title={together ? undefined : "The ticked rows are not next to each other. Move them together first."}
          className={BUTTON}
          onClick={() => bulk(`Joined ${count} into a run.`, (d) => joinRun(d, keys))}
        >
          Join into a run
        </button>
        <button type="button" disabled={pending} className={BUTTON} onClick={() => bulk(`Split the run of ${count}.`, (d) => splitRun(d, keys))}>
          Split run
        </button>
        <RowMenu label="Move to… the ticked rows" items={items} disabled={pending}>
          Move to…
        </RowMenu>
        <button type="button" disabled={pending} aria-expanded={panel === "lineup"} className={BUTTON} onClick={() => toggle("lineup")}>
          Lineup…
        </button>
        <button type="button" disabled={pending} aria-expanded={panel === "cite"} className={BUTTON} onClick={() => toggle("cite")}>
          Cite ticked…
        </button>
        <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={() => remove(keys)}>
          Delete
        </button>
        <IconAction icon="remove" words="Clear the ticks" onClick={clear} />
      </div>
      {/* The panels sit just under the bar, not in it: a tall one scrolls with the page and never covers the setlist. */}
      {panel === "lineup" ? <BulkLineup keys={keys} onClose={() => setPanel(null)} /> : null}
      {panel === "cite" ? <BulkCite keys={keys} onClose={() => setPanel(null)} /> : null}
    </>
  );
}
