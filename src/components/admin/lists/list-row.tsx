"use client";

import { useState } from "react";
import { ListFields } from "@/components/admin/lists/list-fields";
import { ListRow } from "@/components/admin/ui/list-row";
import { CancelClose } from "@/components/admin/ui/cancel-close";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { ListRow as Row } from "@/lib/data/lists";
import type { ListConfig } from "@/lib/lists/config";
import { checkValues, updateEdit, type ListValues } from "@/lib/lists/edits";

const BUTTON = BUTTON_CLASS.secondary;

interface Props {
  config: ListConfig;
  row: Row;
  index: number;
  count: number;
  busy: boolean;
  /** Send one edit to the shared save. `done` runs after a successful save. */
  send: (edit: object, done?: () => void) => void;
  /** Move the value to an index of the list: the move saves at once. */
  move: (to: number) => void;
  /** Report a problem in the form before any save starts. */
  fail: (message: string) => void;
}

function show(value: string | boolean | null | undefined): string {
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value === null || value === undefined || value === "" ? "not set" : value;
}

/**
 * One value of a list, in the one row pattern (HSA-511): its fields, how many records use it, Edit,
 * and the ⋯ menu with Move up, Move down and Delete. A drag or Alt+↑/↓ on the handle also moves it.
 * Each change saves at once; Delete asks once more first.
 */
export function ListRowView({ config, row, index, count, busy, send, move, fail }: Props) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState<ListValues>(row.values);
  const name = String(row.values.name);

  function save(event: React.FormEvent) {
    event.preventDefault();
    const problem = checkValues(config, draft);
    if (problem) return fail(problem);
    const edit = updateEdit(config, row, draft);
    if (!edit) return setEditing(false);
    send(edit, () => setEditing(false));
  }

  if (editing) {
    return (
      <ListRow rowKey={String(row.id)} name={name} index={index} count={count}>
        <form onSubmit={save} aria-label={`Edit ${name}`} className="flex w-full flex-col gap-3">
          <ListFields config={config} values={draft} onChange={setDraft} idPrefix={`edit-${row.id}`} stored={row.values} />
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} aria-busy={busy || undefined} className={BUTTON_CLASS.save}>
              {busy ? "Saving…" : "Save"}
            </button>
            <CancelClose closeWords={`Close Edit ${name} without saving`} disabled={busy} onCancel={() => setEditing(false)} />
          </div>
        </form>
      </ListRow>
    );
  }

  return (
    <ListRow
      rowKey={String(row.id)}
      name={name}
      index={index}
      count={count}
      disabled={busy}
      onMove={move}
      onDelete={() => setConfirming(true)}
      blocked={row.usedBy > 0 ? `In use by ${row.usedBy} ${row.usedBy === 1 ? "record" : "records"}` : null}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="break-words text-lead font-semibold">{name}</p>
        <dl className="break-words">
          {config.fields.slice(1).map((field) => (
            <div key={field.name} className="flex flex-wrap gap-x-2">
              <dt>{field.label}:</dt>
              <dd>{show(row.values[field.name])}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setDraft(row.values);
            setEditing(true);
          }}
          aria-label={`Edit ${name}`}
          className={BUTTON}
        >
          Edit
        </button>
        {confirming ? (
          <>
            <button type="button" disabled={busy} onClick={() => send({ op: "delete", type: config.type, id: row.id, rev: row.rev })} aria-label={`Confirm delete ${name}`} className={BUTTON_CLASS.danger}>
              Confirm delete
            </button>
            <button type="button" onClick={() => setConfirming(false)} className={BUTTON}>
              Keep
            </button>
          </>
        ) : null}
      </div>
    </ListRow>
  );
}
