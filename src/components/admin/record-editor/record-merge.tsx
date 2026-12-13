"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { mergeRecordAction, recordMergePlanAction } from "@/app/admin/(frame)/[kind]/merge-record-action";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { RecordPicker } from "@/components/admin/record-picker";
import { ReviewButtons } from "@/components/admin/review-buttons";
import { Button, Message } from "@/components/admin/ui/components";
import { Modal } from "@/components/admin/ui/modal";
import { useCheckedDelete } from "@/components/admin/use-checked-delete";
import type { RecordReviewProps } from "./review-props";
import type { PickerKind } from "@/lib/data/picker";
import type { RecordMergePlan } from "@/lib/data/records/merge-record";
import {
  ADDRESSES_HEAD,
  addressWords,
  evidenceWords,
  KEEP_BOTH_WORDS,
  keepPickWords,
  joinsWords,
  linksWords,
  mergeButtonWords,
  mergeChangedWords,
  mergeHeadWords,
  MERGING_WORDS,
  mergeThisWords,
  mergeTitleWords,
  mergeUndoWords,
  movesWords,
  namesWords,
  ownFieldsWords,
  pickFirstWords,
  readingMergeWords,
  twinsWords,
} from "@/lib/data/wording/record-merge";
import { OWN_KNOWLEDGE, type EvidenceChoice } from "@/lib/evidence-choice";

/** The address of the kept record's editor after a merge: it says which record went, with an Undo link. */
export const mergedRecordHref = (editorPath: string, changesetId: number) => `${editorPath}?merged=${changesetId}`;

/** True when two reads of the review say the same. */
const sameReview = (a: RecordMergePlan, b: RecordMergePlan) => JSON.stringify(a) === JSON.stringify(b);

/**
 * "Merge into another work…" (and person, band, place, source) in a record editor (HSA-403). It
 * opens the review in the shared modal: pick the record to keep with the shared record picker,
 * then read what moves to it, what goes because it already has the same, the names it takes as
 * other names and the addresses that send readers on, or why the merge cannot go ahead. The merge
 * is one save with its own evidence; one Undo puts both records back. After the save the kept
 * record's editor opens, with a line that says which record went.
 */
export function RecordMerge({ type, id, noun, listPath, recent, fromMenu = false, onClosed }: RecordReviewProps) {
  const router = useRouter();
  const [open, setOpen] = useState(fromMenu);
  const close = () => {
    setOpen(false);
    onClosed?.();
  };
  const [keep, setKeep] = useState<{ id: number; label: string } | null>(null);
  const [plan, setPlan] = useState<RecordMergePlan | null>(null);
  const [evidence, setEvidence] = useState<EvidenceChoice>(OWN_KNOWLEDGE);
  const survivorId = keep?.id ?? 0;
  const readPlan = () => recordMergePlanAction({ type, id, survivorId });
  const { saving, problem, setProblem, form, run } = useCheckedDelete({
    readPlan,
    same: sameReview,
    changedWords: mergeChangedWords(noun),
    action: mergeRecordAction,
    inputOf: (p: RecordMergePlan, chosen) => ({ type, id, rev: p.rev, survivorId: p.survivorId, evidence: chosen }),
    // The review the curator read names the record that stays: open that one, never the picker's latest pick.
    onSaved: (changesetId) => router.push(mergedRecordHref(`${listPath}/${plan?.survivorId ?? survivorId}`, changesetId)),
  });
  const reasonId = useId();

  const openReview = () => {
    setOpen(true);
    current.current = null;
    setKeep(null);
    setPlan(null);
    setProblem(null);
    form.clear();
  };

  // The pick the review is for: a reply for an earlier pick is ignored.
  const current = useRef<number | null>(null);

  const pick = (choice: { id: number; label: string } | null) => {
    current.current = choice?.id ?? null;
    setKeep(choice);
    setPlan(null);
    setProblem(null);
    form.clear();
    if (!choice) return;
    void recordMergePlanAction({ type, id, survivorId: choice.id }).then((result) => {
      if (current.current !== choice.id) return;
      if (result.ok) setPlan(result.data);
      else setProblem(result.error.message);
    });
  };

  // Read the review again just before the merge: if it changed, show the new review and stop.
  const merge = () => {
    if (plan) run(plan, evidence, setPlan);
  };

  const words = mergeButtonWords(plan?.survivorName ?? null, noun);
  const blocked = !plan || plan.refusal !== null;
  return (
    <>
      {fromMenu ? null : (
        <Button type="button" onClick={openReview}>
          {mergeThisWords(noun)}
        </Button>
      )}
      {open ? (
        <Modal title={mergeTitleWords(noun)} busy={saving} onClose={close}>
          {/* No "+ New": a merge keeps a stored record, so a new one makes no sense here. */}
          <RecordPicker kind={type.toLowerCase() as PickerKind} label={keepPickWords(noun)} noun={noun} value={keep} onChange={pick} emptyText="None picked yet" />
          {keep === null ? <p>{pickFirstWords(noun)}</p> : null}
          {keep !== null && plan === null && problem === null ? <p role="status">{readingMergeWords}</p> : null}
          {plan ? (
            plan.refusal ? (
              <Message tone="error">
                <p id={reasonId}>{plan.refusal}</p>
              </Message>
            ) : (
              <>
                <p>{mergeHeadWords(plan.name, plan.survivorName ?? "")}</p>
                <p>{movesWords(plan.moves)}</p>
                {plan.twins.length > 0 ? <p>{twinsWords(plan.survivorName ?? "", plan.twins)}</p> : null}
                {plan.joins.length > 0 ? <p>{joinsWords(plan.joins)}</p> : null}
                {plan.links.length > 0 ? <p>{linksWords(plan.links)}</p> : null}
                {plan.evidence > 0 ? <p>{evidenceWords(plan.survivorName ?? "", plan.evidence)}</p> : null}
                {plan.names.length > 0 ? <p>{namesWords(plan.survivorName ?? "", plan.names)}</p> : null}
                {plan.addresses.length > 0 ? (
                  <>
                    <p>{ADDRESSES_HEAD}</p>
                    <ul className="flex list-disc flex-col gap-1 pl-5">
                      {plan.addresses.map((address) => (
                        <li key={address.from}>{addressWords(address.from, address.to)}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
                <p>{ownFieldsWords(plan.name, plan.survivorName ?? "")}</p>
                <EvidencePicker value={evidence} onChange={setEvidence} recent={recent} />
                <p className="text-small">{mergeUndoWords(noun)}</p>
              </>
            )
          ) : null}
          <ReviewButtons problem={problem} form={form} saving={saving} closeWords={KEEP_BOTH_WORDS} onClose={close}>
            <Button type="button" variant="primary" disabled={blocked || saving} busy={saving} aria-describedby={plan?.refusal ? reasonId : undefined} onClick={merge}>
              {saving ? MERGING_WORDS : words}
            </Button>
          </ReviewButtons>
        </Modal>
      ) : null}
    </>
  );
}
