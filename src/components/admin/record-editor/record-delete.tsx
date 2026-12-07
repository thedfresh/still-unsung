"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { deleteRecordAction, recordDeletePlanAction } from "@/app/admin/(frame)/[kind]/delete-record-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { ReviewButtons } from "@/components/admin/review-buttons";
import { Message, TextLink } from "@/components/admin/ui/components";
import { IconAction, TrashIcon } from "@/components/admin/ui/icon-action";
import { Modal } from "@/components/admin/ui/modal";
import { BUTTON_CLASS } from "@/components/admin/ui/styles";
import { useCheckedDelete } from "@/components/admin/use-checked-delete";
import type { RecordReviewProps } from "./review-props";
import type { RecordDeletePlan } from "@/lib/data/records/delete-record";
import {
  BLOCK_PLACES_SHOWN,
  blockAdvice,
  blockedIntroWords,
  blockHead,
  deleteRecordWords,
  deleteThisWords,
  deleteTitleWords,
  DELETING_WORDS,
  goesWords,
  keepRecordWords,
  OTHERS_CHANGE_WORDS,
  readingWords,
  reviewChangedWords,
  undoNoteWords,
  wikilinkLossWords,
} from "@/lib/data/wording/record-delete";
import { OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";

/** The address of a record list after a delete: it says what went, with an Undo link. */
export const deletedRecordHref = (listPath: string, changesetId: number) => `${listPath}?deleted=${changesetId}`;

/** True when two reads of the review say the same: the same version, refusal, list of what goes and other records that change. */
const sameReview = (a: RecordDeletePlan, b: RecordDeletePlan) => a.rev === b.rev && a.refusal === b.refusal && a.goes.join("|") === b.goes.join("|") && JSON.stringify(a.losses) === JSON.stringify(b.losses);

/**
 * "Delete this work…" (and person, band, place, source) in a record editor (HSA-402): a trash
 * icon that opens the review in the shared modal. The review lists what goes with the record, by
 * kind and count, or what blocks it, each place linked. The delete is one save with its own
 * evidence; the editor's unsaved draft goes with the record. After the save the record list opens
 * with a line that says what went, and its Undo.
 */
export function RecordDelete({ type, id, noun, listPath, recent, fromMenu = false, onClosed }: RecordReviewProps) {
  const router = useRouter();
  const [open, setOpen] = useState(fromMenu);
  const [plan, setPlan] = useState<RecordDeletePlan | null>(null);
  const [evidence, setEvidence] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const readPlan = () => recordDeletePlanAction({ type, id });
  const { saving, problem, setProblem, form, run } = useCheckedDelete({
    readPlan,
    same: sameReview,
    changedWords: reviewChangedWords(noun),
    action: deleteRecordAction,
    inputOf: (p: RecordDeletePlan, chosen) => ({ type, id, rev: p.rev, evidence: chosen }),
    onSaved: (changesetId) => router.push(deletedRecordHref(listPath, changesetId)),
  });
  const reasonId = useId();

  const readReview = () => void readPlan().then((result) => (result.ok ? setPlan(result.data) : setProblem(result.error.message)));
  const openReview = () => {
    setOpen(true);
    setPlan(null);
    setProblem(null);
    form.clear();
    readReview();
  };
  const close = () => {
    setOpen(false);
    onClosed?.();
  };
  // A review opened from the menu reads its plan as it mounts.
  useEffect(() => {
    if (fromMenu) readReview();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the review mounts
  }, []);

  // Read the review again just before the delete: if it changed, show the new list and stop.
  const remove = () => {
    if (plan) run(plan, evidence, setPlan);
  };

  const words = plan ? deleteRecordWords(plan.name) : deleteTitleWords(noun);
  const blocked = !plan || plan.refusal !== null;
  return (
    <>
      {fromMenu ? null : <IconAction icon="delete" words={deleteThisWords(noun)} onClick={openReview} />}
      {open ? (
        <Modal title={deleteTitleWords(noun)} busy={saving} onClose={close}>
          {plan === null && problem === null ? <p role="status">{readingWords(noun)}</p> : null}
          {plan ? (
            plan.refusal ? (
              <Message tone="error">
                <div id={reasonId} className="flex flex-col gap-2">
                  {plan.blocks.length === 0 ? (
                    <p>{plan.refusal}</p>
                  ) : (
                    <>
                      <p>{blockedIntroWords(plan.name)}</p>
                      <ul className="flex list-disc flex-col gap-1 pl-5">
                        {plan.blocks.map((group) => (
                          <li key={`${group.link}|${group.target}`}>
                            {blockHead(group)}:{" "}
                            {group.places.slice(0, BLOCK_PLACES_SHOWN).map((place, i) => (
                              <span key={`${place.href ?? place.name}|${i}`}>
                                {i > 0 ? "; " : ""}
                                {place.href ? <TextLink href={place.href}>{place.name}</TextLink> : place.name}
                              </span>
                            ))}
                            {group.places.length > BLOCK_PLACES_SHOWN ? `; and ${group.places.length - BLOCK_PLACES_SHOWN} more` : ""}
                          </li>
                        ))}
                      </ul>
                      <p>{blockAdvice(plan.blocks)}</p>
                    </>
                  )}
                </div>
              </Message>
            ) : (
              <>
                <p>{goesWords(plan.goes)}</p>
                {plan.losses.links.length > 0 ? (
                  <>
                    <p>{OTHERS_CHANGE_WORDS}</p>
                    <ul className="flex list-disc flex-col gap-1 pl-5">
                      {plan.losses.links.map((line, i) => (
                        <li key={`${line.other.href ?? line.other.name}|${i}`}>
                          {line.other.href ? <TextLink href={line.other.href}>{line.other.name}</TextLink> : line.other.name} {line.tail}.
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {plan.losses.wikilinks ? (
                  <>
                    <p>{wikilinkLossWords(plan.losses.wikilinks.notes, plan.losses.wikilinks.pages)}</p>
                    <ul className="flex list-disc flex-col gap-1 pl-5">
                      {plan.losses.wikilinks.places.map((place, i) => (
                        <li key={`${place.href ?? place.name}|${i}`}>{place.href ? <TextLink href={place.href}>{place.name}</TextLink> : place.name}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <p className="text-small">{undoNoteWords(noun)}</p>
                <EvidencePicker value={evidence} onChange={setEvidence} recent={recent} />
              </>
            )
          ) : null}
          <ReviewButtons problem={problem} form={form} saving={saving} closeWords={keepRecordWords(noun)} onClose={close}>
            <button type="button" disabled={blocked || saving} aria-busy={saving || undefined} aria-label={words} aria-describedby={plan?.refusal ? reasonId : undefined} title={words} className={`${BUTTON_CLASS.danger} inline-flex items-center gap-2`} onClick={remove}>
              <TrashIcon />
              {saving ? DELETING_WORDS : words}
            </button>
          </ReviewButtons>
        </Modal>
      ) : null}
    </>
  );
}
