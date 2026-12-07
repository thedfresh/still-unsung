"use client";

import { useRef, useState, useTransition } from "react";
import { applyAdminPreviewAction, dropAdminPreviewAction, previewAdminChangesAction } from "@/app/admin/save-action";
import { useAdminSave } from "@/components/admin/use-admin-save";
import type { Readout } from "@/lib/changes/readout";
import type { SaveInput } from "@/lib/data/changes/admin-save";
import type { DraftRef } from "@/lib/validation/drafts";

interface Shown {
  token: string;
  changesetId: number;
  readout: Readout;
  draft?: DraftRef;
  /** True once Save sent the token: a token works once. */
  spent: boolean;
}

export interface ServerReview {
  /** The server's preview of the draft, as cards; null before it comes and when the review is closed. */
  readout: Readout | null;
  /** True when Save can send the preview. */
  ready: boolean;
  pending: boolean;
  /** True while Save is applying the preview: the evidence cannot change then. */
  saving: boolean;
  messages: string[];
  conflicts: ReturnType<typeof useAdminSave>["conflicts"];
  /** Ask the server for the preview of these edits. A newer ask replaces an older one. */
  open: (input: SaveInput) => void;
  /** Show a preview that a save returned in place of writing (it changes an address). */
  adopt: (made: { token: string; changesetId: number; readout: Readout }, draft?: DraftRef) => void;
  /**
   * Apply the preview shown: exactly what the cards say, as one change. `remainder` is the draft
   * body that stays when only some changes are ticked.
   */
  apply: (onSaved?: () => void, remainder?: unknown) => void;
  close: () => void;
}

/**
 * The review step of every editor (architecture 5): the server previews the draft's edits, the
 * editor shows that preview, and Save applies it with its token. So what the admin reads is what
 * the apply writes, including a new address and the old one it forwards from. A preview the
 * editor leaves is dropped, so open previews do not pile up.
 */
export function useServerReview(): ServerReview {
  const applier = useAdminSave(applyAdminPreviewAction);
  const [previewing, start] = useTransition();
  const [shown, setShown] = useState<Shown | null>(null);
  const current = useRef<Shown | null>(null);
  const asked = useRef(0);

  const show = (next: Shown | null) => {
    const old = current.current;
    if (old && !old.spent && old.changesetId !== next?.changesetId) void dropAdminPreviewAction({ changesetId: old.changesetId });
    current.current = next;
    setShown(next);
  };

  return {
    readout: shown?.readout ?? null,
    ready: !!shown && !shown.spent && !previewing,
    pending: previewing || applier.pending,
    saving: applier.pending,
    messages: applier.messages,
    conflicts: applier.conflicts,
    open: (input) => {
      applier.clear();
      const ask = ++asked.current;
      start(async () => {
        const result = await previewAdminChangesAction(input);
        const made = result.ok && result.data.status === "preview" ? result.data : null;
        if (ask !== asked.current) {
          if (made) void dropAdminPreviewAction({ changesetId: made.changesetId });
          return;
        }
        show(made && { token: made.token, changesetId: made.changesetId, readout: made.readout, draft: input.draft, spent: false });
        if (!made) applier.report(result);
      });
    },
    adopt: (made, draft) => {
      applier.clear();
      asked.current += 1;
      show({ token: made.token, changesetId: made.changesetId, readout: made.readout, draft, spent: false });
    },
    apply: (onSaved, remainder) => {
      const sent = current.current;
      if (!sent || sent.spent) return;
      show({ ...sent, spent: true });
      applier.save({ token: sent.token, draft: sent.draft, remainder }, () => {
        show(null);
        onSaved?.();
      });
    },
    close: () => {
      asked.current += 1;
      applier.clear();
      show(null);
    },
  };
}
