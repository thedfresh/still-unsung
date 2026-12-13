"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { listChanged } from "@/components/admin/catalogue/list-changed";
import type { ActionResult } from "@/lib/actions";
import type { SaveConflict, SaveInput, SaveResult } from "@/lib/data/changes/admin-save";

type SaveAction<I, R extends SaveResult> = (input: I) => Promise<ActionResult<R>>;

const subscribeNever = () => () => {};

export interface AdminSave<I = SaveInput, R extends SaveResult = SaveResult> {
  /** False until the page is live. A click before that submits the form as a plain request. Keep the submit button disabled until it is true. */
  ready: boolean;
  /** True while a save runs. Disable the Save button and show "Saving…". */
  pending: boolean;
  /** Plain messages for a `role="alert"` region. Empty when there is no problem. */
  messages: string[];
  /** Both versions of each record that moved on. Empty unless there was a version conflict. */
  conflicts: SaveConflict[];
  /** Start a save. `onSaved` runs after a successful one, with its result. The page refreshes first, so the form gets the new `rev`. */
  save: (input: I, onSaved?: (saved: Extract<R, { status: "saved" }>) => void) => void;
  /** Show the problems of a result that saved nothing (a refused preview, for example). */
  report: (result: ActionResult<{ status: string }>) => void;
  clear: () => void;
}

/** The plain messages of a failed action or of a save that wrote nothing. */
function messagesOf(result: ActionResult<{ status: string; messages?: string[] }>): string[] {
  if (!result.ok) {
    const fieldMessages = Object.values(result.error.fields ?? {}).flat();
    return fieldMessages.length > 0 ? fieldMessages : [result.error.message];
  }
  return result.data.messages ?? [];
}

/**
 * The state of one admin save: pending, messages and conflicts. Every edit form uses it, so no
 * form writes its own save logic. After a save the page refreshes and gives the form the new
 * `rev` (docs/CONVENTIONS.md, section 12). The action is the shared save, or the apply of the
 * preview that a review step showed. `onPreview` takes the preview of a save that changes an
 * address: the save writes nothing and the editor shows the review.
 */
export function useAdminSave<I = SaveInput, R extends SaveResult = SaveResult>(
  action: SaveAction<I, R>,
  onPreview?: (made: Extract<SaveResult, { status: "preview" }>) => void,
): AdminSave<I, R> {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeNever, () => true, () => false);
  const [pending, startTransition] = useTransition();
  const [messages, setMessages] = useState<string[]>([]);
  const [conflicts, setConflicts] = useState<SaveConflict[]>([]);

  const clear = () => {
    setMessages([]);
    setConflicts([]);
  };

  const report: AdminSave<I, R>["report"] = (result) => {
    setMessages(messagesOf(result));
    const data = result.ok ? (result.data as Partial<Extract<SaveResult, { status: "conflict" }>>) : null;
    setConflicts(data?.status === "conflict" && data.conflicts ? data.conflicts : []);
  };

  const save: AdminSave<I, R>["save"] = (input, onSaved) => {
    clear();
    startTransition(async () => {
      const result = await action(input);
      if (result.ok && result.data.status === "saved") {
        router.refresh();
        // An index that reads its list in this tab reads again: a rename or a new record shows in it.
        listChanged();
        onSaved?.(result.data as Extract<R, { status: "saved" }>);
        return;
      }
      // A save that changes an address writes nothing: the editor opens the review with this preview.
      if (result.ok && result.data.status === "preview" && onPreview) return onPreview(result.data as Extract<SaveResult, { status: "preview" }>);
      report(result);
    });
  };

  return { ready, pending, messages, conflicts, save, report, clear };
}
