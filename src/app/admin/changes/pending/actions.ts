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

/**
 * Apply an agent's open preview from its page. Success goes to the Changes page, where the change
 * is the newest line; a refusal goes back to the preview's page, which says why.
 */
export async function applyPendingPreviewAction(formData: FormData): Promise<void> {
  const result = await apply(formData);
  redirect(result.ok && result.data.status === "saved" ? "/admin/changes" : pageOf(formData));
}

/** Discard an agent's open preview. Nothing is saved; the page then reads it as discarded. */
export async function discardPendingPreviewAction(formData: FormData): Promise<void> {
  await discard(formData);
  redirect(pageOf(formData));
}
