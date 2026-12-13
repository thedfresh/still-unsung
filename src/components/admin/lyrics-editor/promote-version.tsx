"use client";

import { useId, useState, type ReactNode } from "react";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { IconAction } from "@/components/admin/ui/icon-action";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, COMPACT_INPUT_CLASS, COMPACT_TEXTAREA_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { PromotionForm } from "@/lib/data/lyrics/promote";
import { PASSAGE_CHANGE_OPTIONS, partTitleWords } from "@/lib/data/wording/passages";
import { PROMOTE_WORDS, promoteCountWords, STANDARD_LATER_WORDS, standardWords } from "@/lib/data/wording/promote";
import type { NewPlace, PromotionPlan } from "@/lib/lyrics/promote";
import { clashTexts, editWords, type PromoteChoices } from "@/lib/lyrics/promote-flow";
import { Band, WaitList } from "./lyric-controls";

export interface PromoteStepProps {
  form: PromotionForm;
  choices: PromoteChoices;
  setChoices: (change: (choices: PromoteChoices) => PromoteChoices) => void;
  plan: PromotionPlan;
  /** A passage's label, a variant's name and a row's line, by ID. */
  names: { passage: (id: number) => string; variant: (id: number) => string; row: (id: number) => string };
  locked: boolean;
}

/** Name (needed), "Make this the standard version" (off by default), and "Based on". */
function VersionFacts({ form, choices, setChoices, locked }: PromoteStepProps) {
  const nameId = useId();
  const standardHint = useId();
  const name = choices.name.trim();
  return (
    <Band label="Version">
      <Line label="Name (needed)" htmlFor={nameId} hint={name === "" ? <LineHint>A version needs a name.</LineHint> : undefined}>
        <input id={nameId} className={`${COMPACT_INPUT_CLASS} w-64`} value={choices.name} disabled={locked} aria-required="true" onChange={(e) => setChoices((c) => ({ ...c, name: e.target.value }))} />
      </Line>
      <Line label="Shown by default" hint={<LineHint id={standardHint}>{`${standardWords(choices.standard, name, form.standard?.name ?? null)} ${STANDARD_LATER_WORDS}`}</LineHint>}>
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={choices.standard} disabled={locked} aria-describedby={standardHint} onChange={(e) => setChoices((c) => ({ ...c, standard: e.target.checked }))} />
          Make this the standard version
        </label>
      </Line>
      <Line label="Based on" hint={<LineHint>The version the ticked variants belong to.</LineHint>}>
        <span className="text-small">{form.version.name}</span>
      </Line>
    </Band>
  );
}

/** "Words taken from": his performances, with the recordings cited; × removes one, "+ Cite a show or recording" adds one. */
function WordsTakenFrom({ choices, setChoices, locked, recordings }: PromoteStepProps & { recordings: ReadonlyArray<{ id: number; label: string }> }) {
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState("");
  const [place, setPlace] = useState("");
  const pickId = useId();
  const placeId = useId();
  const free = recordings.filter((r) => !choices.recordings.some((c) => c.recordingId === r.id));
  const add = () => {
    const found = free.find((r) => String(r.id) === picked);
    if (!found) return;
    setChoices((c) => ({ ...c, recordings: [...c.recordings, { recordingId: found.id, place, label: place.trim() === "" ? found.label : `${found.label} · ${place.trim()}` }] }));
    setPicked("");
    setPlace("");
    setAdding(false);
  };
  return (
    <Band label="Words taken from">
      <p className="text-small font-semibold">His performances</p>
      {choices.recordings.length === 0 ? <p className={HINT_CLASS}>No recording cited yet.</p> : null}
      <ul aria-label="Recordings cited" className="flex flex-wrap gap-2">
        {choices.recordings.map((r) => (
          <li key={r.recordingId} className="inline-flex items-center gap-1 rounded-control bg-surface pl-2 text-small">
            {r.label}
            <IconAction icon="remove" words={`Remove ${r.label} from the recordings cited`} disabled={locked} onClick={() => setChoices((c) => ({ ...c, recordings: c.recordings.filter((x) => x.recordingId !== r.recordingId) }))} />
          </li>
        ))}
      </ul>
      <p className={HINT_CLASS}>Suggested: a recording of each row that ticks every variant. Each is a citation of the wording, at its row.</p>
      {adding ? (
        <div className="flex flex-wrap items-end gap-2">
          <label htmlFor={pickId} className="flex flex-col text-small font-semibold">
            Recording
            <select id={pickId} className={COMPACT_INPUT_CLASS} value={picked} disabled={locked} onChange={(e) => setPicked(e.target.value)}>
              <option value="">Choose a recording</option>
              {free.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor={placeId} className="flex flex-col text-small font-semibold">
            Place
            <input id={placeId} className={COMPACT_INPUT_CLASS} placeholder="set 1, row 2" value={place} disabled={locked} onChange={(e) => setPlace(e.target.value)} />
          </label>
          <button type="button" className={BUTTON_CLASS.secondary} disabled={locked || picked === ""} onClick={add}>
            Cite it
          </button>
          <button type="button" className={TEXT_BUTTON_CLASS} onClick={() => setAdding(false)}>
            Close
          </button>
        </div>
      ) : (
        <button type="button" className={`${TEXT_BUTTON_CLASS} self-start`} disabled={locked || free.length === 0} onClick={() => setAdding(true)}>
          + Cite a show or recording
        </button>
      )}
    </Band>
  );
}

/** "From the variants": each ticked variant's passages, how it changes them, and that it stays on the old version. */
function FromTheVariants({ form, choices, names }: PromoteStepProps) {
  const how = (change: string) => PASSAGE_CHANGE_OPTIONS.find(([value]) => value === change)?.[1].toLowerCase() ?? change;
  const rows = form.source.variants.filter((v) => choices.variantIds.includes(v.id)).flatMap((v) => v.passages.map((p) => ({ variant: v, passage: p })));
  return (
    <Band label="From the variants">
      <table aria-label="The variants this version takes in" className="w-full border-collapse text-left text-small">
        <thead>
          <tr>
            {["Variant", "Passage", "How", "After the save"].map((h) => (
              <th key={h} className="border-b border-line px-1 py-1 font-semibold text-body">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ variant, passage }) => (
            <tr key={`${variant.id}-${passage.passageId}`}>
              <td className="border-b border-line px-1 py-1">{variant.name}</td>
              <td className="border-b border-line px-1 py-1">{names.passage(passage.passageId)}</td>
              <td className="border-b border-line px-1 py-1">{how(passage.change)}</td>
              <td className="border-b border-line px-1 py-1 text-muted">{PROMOTE_WORDS.staysOn(form.version.name)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={HINT_CLASS}>The variants are not moved or deleted. Rows that move lose these ticks; rows that stay keep them.</p>
    </Band>
  );
}

/** One place of the new version: its passage, its words (editable), and what changed it. */
function PlaceLine({ props, place, number }: { props: PromoteStepProps; place: NewPlace; number: number }) {
  const { form, choices, setChoices, plan, names, locked } = props;
  const id = useId();
  const markId = useId();
  const label = names.passage(place.passageId);
  const clash = plan.clashes.find((c) => c.passageId === place.passageId);
  const given = choices.words[String(place.passageId)];
  const value = clash ? (given ?? "") : place.wording ?? "";
  const set = (text: string) => setChoices((c) => editWords(form.source, c, place.passageId, text));
  const mark = clash ? null : place.edited ? PROMOTE_WORDS.edited : place.changedBy.length > 0 ? PROMOTE_WORDS.changedBy(place.changedBy.map(names.variant)) : null;
  return (
    <li aria-label={partTitleWords(number, label)} className={`grid gap-2 border-b border-line py-2 sm:grid-cols-[2rem_8rem_minmax(0,1fr)] ${mark ? "bg-surface" : ""}`}>
      <span className="text-small text-muted">{number}</span>
      <span className="text-small font-semibold">{label}</span>
      <div className="flex min-w-0 flex-col gap-1">
        {clash ? (
          <div className="flex flex-col gap-1">
            <p className="text-small font-semibold text-danger">{PROMOTE_WORDS.clash(label)}</p>
            <span className="flex flex-wrap gap-2">
              {clashTexts(form.source, clash).map((text) => (
                <button key={text.variantId} type="button" className={BUTTON_CLASS.secondary} disabled={locked} onClick={() => set(text.wording)}>
                  Use the words of &quot;{text.name}&quot;
                </button>
              ))}
            </span>
          </div>
        ) : null}
        <label htmlFor={id} className="sr-only">
          {partTitleWords(number, label)}: words
        </label>
        <textarea
          id={id}
          className={COMPACT_TEXTAREA_CLASS}
          rows={Math.max(2, value.split("\n").length)}
          value={value}
          disabled={locked}
          aria-describedby={mark ? markId : undefined}
          aria-invalid={clash && (given ?? "").trim() === "" ? true : undefined}
          onChange={(e) => set(e.target.value)}
        />
        {mark ? (
          <span id={markId} className="text-small font-semibold text-gold-darker">
            {mark}
          </span>
        ) : null}
      </div>
    </li>
  );
}

/** A place of the old version that a ticked variant leaves out: struck through, with the variant. */
function LeftOutLine({ props, passageId }: { props: PromoteStepProps; passageId: number }) {
  const { form, choices, names } = props;
  const by = form.source.variants.filter((v) => choices.variantIds.includes(v.id) && v.passages.some((p) => p.passageId === passageId && p.change === "LEFT_OUT"));
  return (
    <li aria-label={`Left out: ${names.passage(passageId)}`} className="grid gap-2 border-b border-line py-2 text-muted sm:grid-cols-[2rem_8rem_minmax(0,1fr)]">
      <span aria-hidden="true">–</span>
      <del className="text-small">{names.passage(passageId)}</del>
      <span className="text-small">{by.map((v) => PROMOTE_WORDS.leftOut(v.name)).join("; ")}</span>
    </li>
  );
}

/** The new version's places in order: the old version's, with a left-out place struck through, then any passage a variant adds. */
function Wording(props: PromoteStepProps) {
  const { form, plan } = props;
  const items: ReactNode[] = [];
  let next = 0;
  for (const [i, place] of form.source.places.entries()) {
    if (plan.leftOut.includes(place.passageId)) {
      items.push(<LeftOutLine key={`out-${i}`} props={props} passageId={place.passageId} />);
      continue;
    }
    const made = plan.places[next];
    next += 1;
    if (made) items.push(<PlaceLine key={`place-${next}`} props={props} place={made} number={next} />);
  }
  for (; next < plan.places.length; next += 1) items.push(<PlaceLine key={`place-${next + 1}`} props={props} place={plan.places[next]} number={next + 1} />);
  const changed = plan.places.filter((p) => p.changedBy.length > 0 || p.edited).length;
  return (
    <Band label="Wording">
      <p className={HINT_CLASS}>
        {promoteCountWords.places(plan.places.length)} · {promoteCountWords.linesChanged(changed)} changed. A passage placed twice takes the same words at both places.
      </p>
      <ol aria-label="Wording of the new version, place by place" className="flex flex-col">
        {items}
      </ol>
    </Band>
  );
}

/**
 * Step 2 of "Make a version from these…" (HSA-376): the new version opens in place in the centre,
 * filled from the old version with the ticked variants' words. Nothing is saved until step 3.
 * "Next" waits for a name and for one text where two variants give a passage different words.
 */
export function PromoteVersion({ problems, onCancel, onNext, recordings, ...props }: PromoteStepProps & { problems: string[]; onCancel: () => void; onNext: () => void; recordings: ReadonlyArray<{ id: number; label: string }> }) {
  const headingId = useId();
  const waitId = useId();
  const n = props.choices.variantIds.length;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card border-2 border-gold-darker p-3">
      <h2 id={headingId} className="text-lg font-semibold">
        New version of the words, from {promoteCountWords.variants(n)}
      </h2>
      <VersionFacts {...props} />
      <WordsTakenFrom {...props} recordings={recordings} />
      <FromTheVariants {...props} />
      <Wording {...props} />
      <p className={HINT_CLASS}>A line you edit here is marked &quot;{PROMOTE_WORDS.edited}&quot;, not &quot;changed by the variant&quot;.</p>
      <WaitList id={waitId} problems={problems} />
      <p className="flex flex-wrap gap-2">
        <button type="button" className={BUTTON_CLASS.secondary} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" data-promote-next className={BUTTON_CLASS.primary} disabled={problems.length > 0 || props.locked} aria-describedby={problems.length > 0 ? waitId : undefined} onClick={onNext}>
          {PROMOTE_WORDS.next}
        </button>
      </p>
    </section>
  );
}
