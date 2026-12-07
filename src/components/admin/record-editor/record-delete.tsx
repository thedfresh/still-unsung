"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { deleteRecordAction, recordDeletePlanAction } from "@/app/admin/[kind]/delete-record-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { Button, Message, TextLink } from "@/components/admin/ui/components";
import { IconAction, TrashIcon } from "@/components/admin/ui/icon-action";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useCheckedDelete } from "@/components/admin/use-checked-delete";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { RecordDeletePlan } from "@/lib/data/records/delete-record";
import { BLOCK_PLACES_SHOWN, blockHead, deleteRecordWords, deleteThisWords } from "@/lib/data/wording/record-delete";
import { OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";

/** The address of a record list after a delete: it says what went, with an Undo link. */
export const deletedRecordHref = (listPath: string, changesetId: number) => `${listPath}?deleted=${changesetId}`;

/** True when two reads of the review say the same: the same version, refusal and list of what goes. */
const sameReview = (a: RecordDeletePlan, b: RecordDeletePlan) => a.rev === b.rev && a.refusal === b.refusal && a.goes.join("|") === b.goes.join("|");

/**
 * "Delete this work…" (and person, band, place, source) in a record editor (HSA-402): a trash
 * icon that opens the review in the shared modal. The review lists what goes with the record, by
 * kind and count, or what blocks it, each place linked. The delete is one save with its own
 * evidence; the editor's unsaved draft goes with the record. After the save the record list opens
 * with a line that says what went, and its Undo.
 */
export function RecordDelete({ type, id, noun, listPath, recent }: { type: string; id: number; noun: string; listPath: string; recent: RecentEvidence[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<RecordDeletePlan | null>(null);
  const [evidence, setEvidence] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const readPlan = () => recordDeletePlanAction({ type, id });
  const { saving, problem, setProblem, form, run } = useCheckedDelete({
    readPlan,
    same: sameReview,
    changedWords: `What goes with the ${noun} changed while this review was open. Read the new list, then delete again.`,
    action: deleteRecordAction,
    inputOf: (p: RecordDeletePlan, chosen) => ({ type, id, rev: p.rev, evidence: chosen }),
    onSaved: (changesetId) => router.push(deletedRecordHref(listPath, changesetId)),
  });
  const reasonId = useId();

  const openReview = () => {
    setOpen(true);
    setPlan(null);
    setProblem(null);
    form.clear();
    void readPlan().then((result) => (result.ok ? setPlan(result.data) : setProblem(result.error.message)));
  };

  // Read the review again just before the delete: if it changed, show the new list and stop.
  const remove = () => {
    if (plan) run(plan, evidence, setPlan);
  };

  const words = plan ? deleteRecordWords(plan.name) : deleteThisWords(noun).replace("…", "");
  const blocked = !plan || plan.refusal !== null;
  return (
    <>
      <IconAction icon="delete" words={deleteThisWords(noun)} onClick={openReview} />
      {open ? (
        <Modal title={deleteThisWords(noun).replace("…", "")} busy={saving} onClose={() => setOpen(false)}>
          {plan === null && problem === null ? <p role="status">Reading what goes with the {noun}…</p> : null}
          {plan ? (
            plan.refusal ? (
              <Message tone="error">
                <div id={reasonId} className="flex flex-col gap-2">
                  {plan.blocks.length === 0 ? (
                    <p>{plan.refusal}</p>
                  ) : (
                    <>
                      <p>The {plan.name} cannot be deleted while these point at it. Move them to another record or delete them first.</p>
                      <ul className="flex list-disc flex-col gap-1 pl-5">
                        {plan.blocks.map((group) => (
                          <li key={`${group.link}|${group.target}`}>
                            {blockHead(group)}:{" "}
                            {group.places.slice(0, BLOCK_PLACES_SHOWN).map((place, i) => (
                              <span key={place.name}>
                                {i > 0 ? "; " : ""}
                                {place.href ? <TextLink href={place.href}>{place.name}</TextLink> : place.name}
                              </span>
                            ))}
                            {group.places.length > BLOCK_PLACES_SHOWN ? `; and ${group.places.length - BLOCK_PLACES_SHOWN} more` : ""}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              </Message>
            ) : (
              <>
                <p>{plan.goes.length > 0 ? `These go with it, in the same save: ${plan.goes.join(", ")}.` : "Nothing else goes with it."}</p>
                <p className="text-small">Unsaved changes in this editor go too. One Undo in the changes brings the {noun} back with everything that went.</p>
                <EvidencePicker value={evidence} onChange={setEvidence} recent={recent} />
              </>
            )
          ) : null}
          <SaveProblems messages={[...(problem ? [problem] : []), ...form.messages]} conflicts={form.conflicts} />
          <p className="flex flex-wrap gap-2">
            <button type="button" disabled={blocked || saving} aria-busy={saving || undefined} aria-label={words} aria-describedby={plan?.refusal ? reasonId : undefined} title={words} className={`${BUTTON_CLASS.danger} inline-flex items-center gap-2`} onClick={remove}>
              <TrashIcon />
              {saving ? "Deleting…" : words}
            </button>
            <Button type="button" variant="quiet" disabled={saving} onClick={() => setOpen(false)} data-autofocus>
              Keep the {noun}
            </Button>
          </p>
        </Modal>
      ) : null}
    </>
  );
}
