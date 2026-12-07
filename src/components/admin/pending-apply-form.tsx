"use client";

import { useActionState } from "react";
import { applyPendingPreviewAction, type ApplyState } from "@/app/admin/(frame)/changes/pending/actions";
import { Button, Message } from "@/components/admin/ui/components";

/**
 * The "Apply this change" form of an agent's open preview. A refused apply shows its reasons
 * here, with the note that the agent must make a new preview.
 */
export function PendingApplyForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyPendingPreviewAction, { messages: [] });
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="changesetId" value={id} />
      <Button type="submit" busy={pending}>
        Apply this change
      </Button>
      {state.messages.length > 0 ? (
        <Message tone="error">
          {state.messages.map((message) => (
            <p key={message}>{message}</p>
          ))}
        </Message>
      ) : null}
    </form>
  );
}
