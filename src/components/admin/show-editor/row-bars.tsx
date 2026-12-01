"use client";

import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { liveSets, moveToNewSet, nextSetTypeId, relocate, stepRows } from "@/lib/shows/draft-moves";
import { BUTTON, SECTION_CARD, useEditor } from "./editor-context";
import { RowMenu } from "./row-menu";
import { useRowTools } from "./row-tools";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The question before a delete that takes records with it: it lists what goes, in the same save. */
export function DeleteConfirm({ anchor }: { anchor: string }) {
  const { asking, confirm, cancel } = useRowTools();
  const { pending } = useEditor();
  if (!asking || asking.anchor !== anchor) return null;
  return (
    <div role="alertdialog" aria-label="Confirm the delete" className="flex w-full flex-col gap-2 rounded-card border-2 border-danger bg-paper p-3">
      {asking.setKey !== null ? (
        <p className="font-semibold">
          Delete this set with its {plural(asking.rows, "row", "rows")}?
          {asking.attached.length > 0 ? ` These go with them, in the same save: ${asking.attached.join(", ")}.` : " Nothing else goes with them."}
        </p>
      ) : (
        <p className="font-semibold">
          Delete {plural(asking.rows, "row", "rows")}? These go with {asking.rows === 1 ? "it" : "them"}, in the same save: {asking.attached.join(", ")}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={confirm}>
          {asking.setKey !== null ? "Delete the set" : `Delete with ${asking.attached.length === 1 ? "it" : "them"}`}
        </button>
        <button type="button" className={BUTTON} onClick={cancel}>
          Keep
        </button>
      </div>
    </div>
  );
}

/** The line after a delete. Undo brings back the rows and everything that hung from them. */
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

/** The bar for the ticked rows: Up, Down, Move to, Delete and Clear. */
export function SelectionBar() {
  const { doc, update, setTypes, pending } = useEditor();
  const { selected, clear, remove } = useRowTools();
  if (selected.size === 0) return null;
  const keys = [...selected];
  const typeName = (id: number) => setTypes.find((t) => t.id === id)?.label ?? "";
  const items = [
    ...liveSets(doc).map((set, index) => ({
      label: `Set ${index + 1}: ${typeName(set.setTypeId)}`,
      onSelect: () => update((d) => relocate(d, keys, { setKey: set.key, at: { kind: "end" } })),
    })),
    { label: "A new set", onSelect: () => update((d) => moveToNewSet(d, keys, nextSetTypeId(setTypes, liveSets(d).at(-1)?.setTypeId))) },
  ];
  return (
    <div role="region" aria-label="Ticked rows" className={`${SECTION_CARD} sticky top-0 z-20 flex flex-wrap items-center gap-2`}>
      <span className="font-semibold">{plural(selected.size, "row", "rows")} ticked</span>
      <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => stepRows(d, keys, -1))}>
        Up
      </button>
      <button type="button" disabled={pending} className={BUTTON} onClick={() => update((d) => stepRows(d, keys, 1))}>
        Down
      </button>
      <RowMenu label="Move to… the ticked rows" items={items} disabled={pending}>
        Move to…
      </RowMenu>
      <button type="button" disabled={pending} className={BUTTON_CLASS.danger} onClick={() => remove(keys, "bar")}>
        Delete
      </button>
      <button type="button" className={BUTTON} onClick={clear}>
        Clear
      </button>
      <DeleteConfirm anchor="bar" />
    </div>
  );
}
