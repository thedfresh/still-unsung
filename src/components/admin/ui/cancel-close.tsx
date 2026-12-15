"use client";

import { IconAction } from "@/components/admin/ui/icon-action";
import { TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";

interface Props {
  /** Closes the box without saving and drops what it added. */
  onCancel: () => void;
  /** The ×'s words, its accessible name and tooltip: "Close the search for person". */
  closeWords: string;
  /** The Cancel button's accessible name, when "Cancel" alone is not clear: "Cancel the new note". It starts with "Cancel". */
  cancelName?: string;
  disabled?: boolean;
}

/**
 * The one way out of an add or edit box in the admin (HSA-555): a Cancel button and an ×, side by
 * side. Both close the box without saving and drop what it added. A search line, a new row of a
 * list, the add and edit forms of a list page and "Add a set" use it.
 */
export function CancelClose({ onCancel, closeWords, cancelName, disabled = false }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <button type="button" disabled={disabled} aria-label={cancelName} onClick={onCancel} className={TEXT_BUTTON_CLASS}>
        Cancel
      </button>
      <IconAction icon="remove" words={closeWords} disabled={disabled} onClick={onCancel} />
    </span>
  );
}
