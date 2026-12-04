"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { defineAction } from "@/lib/actions";
import { applyPendingPreview } from "@/lib/data/changes/admin-save";
import { discardPreview } from "@/lib/data/changes/apply";
import { idSchema } from "@/lib/ids";

const input = z.object({ changesetId: idSchema });

const apply = defineAction({ input, roles: ["ADMIN"], run: (value, user) => applyPendingPreview(value.changesetId, async () => user) });

const discard = defineAction({ input, roles: ["ADMIN"], run: (value, user) => discardPreview(user, value.changesetId) });

const pageOf = (formData: FormData) => {
  const id = formData.get("changesetId");
  return typeof id === "string" && /^[1-9][0-9]*$/.test(id) ? `/admin/changes/pending/${id}` : "/admin/changes/pending";
};

/** What the apply form shows after a refused apply: the reasons, in plain words. */
export interface ApplyState {
  messages: string[];
}

const NEW_PREVIEW = "Nothing was saved. The agent must make a new preview.";

/**
 * Apply an agent's open preview from its page. Success goes to the Changes page, where the change
 * is the newest line. A refusal stays on the page and returns its reasons, then says the agent must
 * make a new preview: the apply used the preview's token.
 */
export async function applyPendingPreviewAction(_previous: ApplyState, formData: FormData): Promise<ApplyState> {
  const result = await apply(formData);
  if (result.ok && result.data.status === "saved") redirect("/admin/changes");
  const reasons = !result.ok ? [result.error.message] : "messages" in result.data ? result.data.messages : [];
  return { messages: [...reasons, NEW_PREVIEW] };
}

/** Discard an agent's open preview. Nothing is saved; the page then reads it as discarded. */
export async function discardPendingPreviewAction(formData: FormData): Promise<void> {
  await discard(formData);
  redirect(pageOf(formData));
}
