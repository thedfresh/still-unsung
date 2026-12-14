"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { defineAction, type ActionResult } from "@/lib/actions";
import { applyPendingPreview, type SaveResult } from "@/lib/data/changes/admin-save";
import { discardPreview } from "@/lib/data/changes/apply";
import { keepCopiedProposal, proposalOutcome, requireProposalOnShow, type ProposalOutcome } from "@/lib/data/changes/pending";
import { idSchema } from "@/lib/ids";

const input = z.object({ changesetId: idSchema });

const apply = defineAction({ input, roles: ["ADMIN"], run: (value, user) => applyPendingPreview(value.changesetId, async () => user) });

const discard = defineAction({
  input,
  roles: ["ADMIN"],
  run: async (value, user) => {
    await discardPreview(user, value.changesetId);
    // The Changes count counts open previews: read the admin frame again.
    revalidatePath("/admin", "layout");
  },
});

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
  if (result.ok && result.data.status === "saved") {
    revalidatePath("/admin", "layout");
    redirect("/admin/changes");
  }
  const reasons = !result.ok ? [result.error.message] : "messages" in result.data ? result.data.messages : [];
  return { messages: [...reasons, NEW_PREVIEW] };
}

const proposalInput = z.object({ changesetId: idSchema, showId: idSchema });

/** An action on an agent's proposal from the show editor: refused unless it is an agent's proposal that names the show. */
const onShow = <T,>(act: (changesetId: number, user: Parameters<Parameters<typeof defineAction>[0]["run"]>[1], showId: number) => Promise<T>) =>
  defineAction({
    input: proposalInput,
    roles: ["ADMIN"],
    run: async (value, user) => {
      await requireProposalOnShow(value.changesetId, value.showId);
      return act(value.changesetId, user, value.showId);
    },
  });

const applyOnShow = onShow((changesetId, user) => applyPendingPreview(changesetId, async () => user));

const discardOnShow = onShow((changesetId, user) => discardPreview(user, changesetId));

/**
 * HSA-232: apply an agent's proposal from the show editor's drawer. The same apply as the
 * preview's page; the editor reads the show again in place of a redirect. A changeset of
 * another path, or one that does not name the show, is refused.
 */
export async function applyProposalAction(input: { changesetId: number; showId: number }): Promise<ActionResult<SaveResult>> {
  return applyOnShow(input);
}

const readOnShow = onShow((changesetId, _user, showId) => proposalOutcome(changesetId, showId));

/**
 * HSA-395: "Copy into my draft" reads the show before and after the proposal, its evidence and the
 * records it writes. Nothing is written; the editor puts the proposal into its draft, then
 * discards the proposal. Refused as the apply is.
 */
export async function readProposalForCopyAction(input: { changesetId: number; showId: number }): Promise<ActionResult<ProposalOutcome>> {
  return readOnShow(input);
}

const keepCopyInput = proposalInput.extend({ body: z.unknown() });

const keepCopy = defineAction({
  input: keepCopyInput,
  roles: ["ADMIN"],
  run: (value, user) => keepCopiedProposal(user, value.changesetId, value.showId, value.body),
});

/**
 * HSA-395: keep the show draft that holds the copied proposal and discard the proposal, in one
 * transaction. If the draft is not kept, the proposal stays open. The editor adopts the draft
 * only after this succeeds.
 */
export async function keepCopiedProposalAction(input: { changesetId: number; showId: number; body: unknown }): Promise<ActionResult<void>> {
  return keepCopy(input);
}

/** HSA-232: discard an agent's proposal from the show editor's drawer. Nothing is saved. Refused as the apply is. */
export async function discardProposalAction(input: { changesetId: number; showId: number }): Promise<ActionResult<void>> {
  return discardOnShow(input);
}

/** Discard an agent's open preview. Nothing is saved; the page then reads it as discarded. */
export async function discardPendingPreviewAction(formData: FormData): Promise<void> {
  await discard(formData);
  redirect(pageOf(formData));
}
