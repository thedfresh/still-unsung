"use client";

import { useId } from "react";
import { EvidencePicker } from "@/components/admin/evidence-picker";
import { SaveProblems } from "@/components/admin/save-problems";
import { TextLink } from "@/components/admin/ui/components";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence, SaveConflict } from "@/lib/data/changes/admin-save";
import { onSaveWords, PROMOTE_WORDS, rowsMoveWords, rowsTickSomeWords, standardWords } from "@/lib/data/wording/promote";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import type { RowPlan } from "@/lib/lyrics/promote";
import { setAllRows, setRendition, setRow } from "@/lib/lyrics/promote-flow";
import { Band, WaitList } from "./lyric-controls";
import type { PromoteStepProps } from "./promote-version";


const ticksWords = (n: number) => `${n} ${n === 1 ? "tick" : "ticks"} removed`;

/** A row by its line, linked to the row in the show editor. */
function RowLink({ form, segmentId }: { form: PromoteStepProps["form"]; segmentId: number }) {
  const row = form.rows[String(segmentId)];
  return row ? <TextLink href={row.href}>{row.line}</TextLink> : <span>{`segment ${segmentId}`}</span>;
}

/** One row that ticks only some: "Move it" (with a rendition for each passage named) or "Leave it" (the default). */
function PartialRow({ props, row }: { props: PromoteStepProps; row: RowPlan }) {
  const { form, choices, setChoices, names, locked } = props;
  const name = useId();
  const line = names.row(row.segmentId);
  const move = choices.rows[String(row.segmentId)]?.move === true;
  const ticked = row.promotedTicks.map((t) => names.variant(t.variantId));
  return (
    <li aria-label={line} className="flex flex-col gap-1 rounded-card border border-line p-2">
      <RowLink form={form} segmentId={row.segmentId} />
      <span className={HINT_CLASS}>
        ticks: {ticked.join(", ")}
        {row.missing.length > 0 ? ` · not: ${row.missing.map(names.variant).join(", ")}` : ""}
      </span>
      <div role="radiogroup" aria-label={`What happens to ${line}`} className="flex flex-wrap gap-x-4">
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="radio" name={name} className={COMPACT_CHOICE_INPUT_CLASS} checked={move} disabled={locked} onChange={() => setChoices((c) => setRow(c, row.segmentId, true))} />
          {PROMOTE_WORDS.moveIt}
        </label>
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="radio" name={name} className={COMPACT_CHOICE_INPUT_CLASS} checked={!move} disabled={locked} onChange={() => setChoices((c) => setRow(c, row.segmentId, false))} />
          {PROMOTE_WORDS.leaveIt(form.version.name)}
        </label>
      </div>
      {move ? (
        <div className="flex flex-col gap-1">
          <span className={HINT_CLASS}>
            {ticksWords(row.promotedTicks.length + row.lost.length)}.
            {row.lost.length > 0 ? ` It loses the tick on ${row.lost.map((t) => `"${names.variant(t.variantId)}"`).join(", ")}: a variant belongs to one version.` : ""}
          </span>
          {row.renditionPassages.map((passageId) => (
            <RenditionLine key={passageId} props={props} row={row} passageId={passageId} />
          ))}
        </div>
      ) : (
        <span className={HINT_CLASS}>Nothing on the row changes. It keeps its ticks.</span>
      )}
    </li>
  );
}

/** A moved row's rendition at one passage, where he sang the old version's words. Save waits until it is described. */
function RenditionLine({ props, row, passageId }: { props: PromoteStepProps; row: RowPlan; passageId: number }) {
  const { choices, setChoices, names, locked } = props;
  const id = useId();
  const value = choices.rows[String(row.segmentId)]?.renditions[String(passageId)] ?? "";
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-small font-semibold">
      Rendition at {names.passage(passageId)}: he sang the words of {props.form.version.name} here
      <input
        id={id}
        className={COMPACT_INPUT_CLASS}
        placeholder="what he sang, in a few words"
        value={value}
        disabled={locked}
        aria-invalid={value.trim() === "" ? true : undefined}
        onChange={(e) => setChoices((c) => setRendition(c, row.segmentId, passageId, e.target.value))}
      />
    </label>
  );
}

interface ReviewProps extends PromoteStepProps {
  title: string;
  problems: string[];
  evidence: EvidenceChoice;
  setEvidence: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
  save: { pending: boolean; messages: string[]; conflicts: SaveConflict[] };
  /** True when the page was opened from a show. */
  joined: boolean;
  unused: number[];
  onBack: () => void;
  onSave: () => void;
}

/**
 * Step 3 of "Make a version from these…" (HSA-376): the new version, the rows that move to it, and
 * the rows that tick only some, each left on the old version unless "Move it" is chosen with its
 * renditions. Save makes one change, with one History entry that Undo reverses whole.
 */
export function PromoteReview(props: ReviewProps) {
  const { form, choices, setChoices, plan, names, title, problems, evidence, setEvidence, recent, save, joined, unused, onBack, onSave, locked } = props;
  const headingId = useId();
  const waitId = useId();
  const name = choices.name.trim();
  const changed = plan.places.filter((p) => p.changedBy.length > 0).length;
  const moved = plan.partial.filter((row) => choices.rows[String(row.segmentId)]?.move === true).length;
  const variantNames = choices.variantIds.map(names.variant);
  const busy = locked || save.pending;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card border-2 border-ink p-3">
      <h2 id={headingId} className="text-lg font-semibold">
        Review and save the new version
      </h2>
      <p className={HINT_CLASS}>One change: a version made from {variantNames.length === 1 ? "1 variant" : `${variantNames.length} variants`}. It saves as one, and undoes as one.</p>
      {joined ? <p className="text-small">{PROMOTE_WORDS.joined}</p> : null}

      <Band label="The new version">
        <p>
          + <strong>{name}</strong>, a version of the words of {title}
        </p>
        <p className={HINT_CLASS}>
          Based on {form.version.name} · words taken from his performances, {choices.recordings.length} {choices.recordings.length === 1 ? "recording" : "recordings"} cited · {plan.places.length}{" "}
          {plan.places.length === 1 ? "place" : "places"}, {changed} {changed === 1 ? "line" : "lines"} changed by: {variantNames.join(", ")}
        </p>
        <p className={HINT_CLASS}>{standardWords(choices.standard, name, form.standard?.name ?? null)}</p>
      </Band>

      <Band label={rowsMoveWords(plan.full.length)}>
        <p className={HINT_CLASS}>
          They tick every variant and no other, by show date. Words version: {form.version.name} → {name}.
        </p>
        <ul aria-label="Rows that move" className="flex flex-col">
          {plan.full.map((row) => (
            <li key={row.segmentId} className="flex flex-wrap justify-between gap-2 border-b border-line py-1 text-small">
              <RowLink form={form} segmentId={row.segmentId} />
              <span className="text-muted">{ticksWords(row.promotedTicks.length)}</span>
            </li>
          ))}
        </ul>
      </Band>

      {plan.partial.length > 0 ? (
        <Band label={rowsTickSomeWords(plan.partial.length)}>
          <p className={HINT_CLASS}>Choose for each. A row stays on {form.version.name} unless you move it.</p>
          {plan.partial.length > 1 ? (
            <p className="flex flex-wrap gap-2">
              <button type="button" className={BUTTON_CLASS.secondary} disabled={busy} onClick={() => setChoices((c) => setAllRows(plan, c, true))}>
                Move all
              </button>
              <button type="button" className={BUTTON_CLASS.secondary} disabled={busy} onClick={() => setChoices((c) => setAllRows(plan, c, false))}>
                Leave all
              </button>
            </p>
          ) : null}
          <ul aria-label="Rows that tick only some" className="flex flex-col gap-2">
            {plan.partial.map((row) => (
              <PartialRow key={row.segmentId} props={props} row={row} />
            ))}
          </ul>
        </Band>
      ) : null}

      <Band label="On save">
        <ul className="flex flex-col gap-1 text-small">
          {onSaveWords({
            newName: name,
            places: plan.places.length,
            citations: choices.recordings.length,
            full: plan.full.length,
            moved,
            staying: plan.partial.length - moved,
            oldName: form.version.name,
            variants: choices.variantIds.length,
            unusedNames: unused.map(names.variant),
          }).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Band>

      <EvidencePicker value={evidence} onChange={setEvidence} recent={recent} />
      <WaitList id={waitId} problems={problems} />
      <SaveProblems messages={save.messages} conflicts={save.conflicts} />
      <p className={HINT_CLASS}>{PROMOTE_WORDS.undo}</p>
      <p className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON_CLASS.secondary} disabled={save.pending} onClick={onBack}>
          Back
        </button>
        <button type="button" className={BUTTON_CLASS.save} disabled={busy || problems.length > 0} aria-busy={save.pending || undefined} aria-describedby={problems.length > 0 ? waitId : undefined} onClick={onSave}>
          {save.pending ? "Saving…" : "Save"}
        </button>
      </p>
    </section>
  );
}
