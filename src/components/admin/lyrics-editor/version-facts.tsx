"use client";

import { useId, useState, type ReactNode } from "react";
import { CiteMark } from "@/components/admin/citations/cite-mark";
import { RecordPicker } from "@/components/admin/record-picker";
import { Choices } from "@/components/admin/ui/choice-select";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { IconAction } from "@/components/admin/ui/icon-action";
import { COMPACT_INPUT_CLASS } from "@/components/admin/ui/styles";
import { WORDS_FROM_OPTIONS } from "@/lib/data/wording/passages";
import { addBasis, addVersion, basisChoices, patchVersion, removeBasis, versionName, type FirstKnown, type VersionDraft, type VersionFields } from "@/lib/lyrics/draft";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { versionChoices } from "./lyric-controls";
import type { PersonPick } from "@/lib/people/new-person";
import { citeProps, lyricPersonMaker, type VersionProps } from "./version-cite";

/** What a fact of the opened version receives: the version's parts, and a way to change its facts. */
type FactProps = VersionProps & { set: (patch: Partial<VersionFields>) => void };

/** A text box on its own line. */
export function TextLine({ label, value, onChange, placeholder, after, hint, required = false }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; after?: ReactNode; hint?: ReactNode; required?: boolean }) {
  const id = useId();
  return (
    <Line label={label} htmlFor={id} hint={hint}>
      <input id={id} value={value} placeholder={placeholder} aria-required={required || undefined} onChange={(e) => onChange(e.target.value)} className={`${COMPACT_INPUT_CLASS} w-64`} />
      {after}
    </Line>
  );
}

/**
 * "First known from": a person or a band (item 100), then what follows it on the line (how sure,
 * the cite mark). A version, a variant (HSA-371) and a rendition use it. `makePerson` offers
 * "+ New person" where the draft can make one (HSA-513).
 */
export function FirstKnownPicker({ value, onChange, after, makePerson }: { value: FirstKnown | null; onChange: (value: FirstKnown | null) => void; after: ReactNode; makePerson?: (name: string) => PersonPick }) {
  const [kind, setKind] = useState<"person" | "band">(value?.kind ?? "person");
  return (
    <>
      <Segmented label="First known from" options={[["person", "A person"], ["band", "A band"]]} value={kind} onChange={(v) => setKind(v as "person" | "band")} />
      {/* "+ New person" only where the caller can make one (the lyric draft, not yet a rendition). No draft here makes a band. */}
      <RecordPicker
        kind={kind}
        label={kind === "person" ? "First known from: the person" : "First known from: the band"}
        value={value?.kind === kind ? value : null}
        emptyText="Not known"
        onChange={(choice) => onChange(choice ? { kind, id: choice.id, label: choice.label } : null)}
        onNew={kind === "person" && makePerson ? (name) => onChange({ kind: "person", ...makePerson(name) }) : undefined}
        after={after}
      />
    </>
  );
}

type Origin = { id: number; label: string };

/** "Origin: who made the change": a person, how sure, then the cite mark. A variant (HSA-371) and a rendition (HSA-372) both use it; `makePerson` as in `FirstKnownPicker`. */
export function OriginPicker({ value, certainty, onChange, cite, makePerson }: { value: Origin | null; certainty: string; onChange: (patch: { origin?: Origin | null; originCertainty?: string }) => void; cite: ReactNode; makePerson?: (name: string) => PersonPick }) {
  return (
    // "+ New person" only where the caller can make one: the lyric draft, not yet a rendition.
    <RecordPicker
      kind="person"
      label="Origin: who made the change"
      value={value}
      emptyText="Not known"
      onChange={(choice) => onChange({ origin: choice ? { id: choice.id, label: choice.label } : null })}
      onNew={makePerson ? (name) => onChange({ origin: makePerson(name) }) : undefined}
      after={
        <>
          <HowSure fact="the origin" value={certainty} onChange={(v) => onChange({ originCertainty: v })} />
          {cite}
        </>
      }
    />
  );
}

/** "First known from" of the version, with how sure and its cite mark. */
export function FirstKnownFrom(props: FactProps) {
  const { version, set } = props;
  return (
    <FirstKnownPicker
      value={version.firstKnownFrom}
      onChange={(firstKnownFrom) => set({ firstKnownFrom })}
      makePerson={lyricPersonMaker(props.draft)}
      after={
        <>
          <HowSure fact="first known from them" value={version.firstKnownFromCertainty} onChange={(v) => set({ firstKnownFromCertainty: v })} />
          <CiteMark {...citeProps(props)} aspect="VERSION_FIRST_KNOWN_FROM" />
        </>
      }
    />
  );
}

/** "Changed by": a person, with how sure and its cite mark. */
export function ChangedBy(props: FactProps) {
  const { version, set } = props;
  const makePerson = lyricPersonMaker(props.draft);
  return (
    <RecordPicker
      kind="person"
      label="Changed by"
      value={version.changedBy}
      emptyText="Not known"
      onChange={(choice) => set({ changedBy: choice ? { id: choice.id, label: choice.label } : null })}
      onNew={makePerson ? (name) => set({ changedBy: makePerson(name) }) : undefined}
      after={
        <>
          <HowSure fact="who changed it" value={version.changedByCertainty} onChange={(v) => set({ changedByCertainty: v })} />
          <CiteMark {...citeProps(props)} aspect="VERSION_CHANGED_BY" />
        </>
      }
    />
  );
}

/** The kind of evidence: an editable list (`EvidenceKind`), or not known. */
export function EvidenceKind({ data, version, set }: FactProps) {
  const options: Array<[string, string]> = [["", "Not known"], ...data.evidenceKinds.map((kind): [string, string] => [String(kind.id), kind.label])];
  return <Choices label="Kind of evidence" options={options} value={version.evidenceKindId === null ? "" : String(version.evidenceKindId)} onChange={(v) => set({ evidenceKindId: v === "" ? null : Number(v) })} />;
}

/**
 * "Based on": the other versions of the work this one is based on, each with ×, then the picker
 * line to add another. "+ New version" makes one on the work in the same draft, with the typed
 * name, and bases this one on it.
 */
export function BasedOn({ draft, version }: VersionProps) {
  const byKey = new Map(draft.doc.versions.map((v) => [v.key, v]));
  const shown = version.basedOn.filter((b) => !b.removed);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {shown.length > 0 ? (
        <Line label="Based on">
          <BasisList draft={draft} version={version} byKey={byKey} />
        </Line>
      ) : null}
      <ChoicePicker
        label={shown.length === 0 ? "Based on" : "Also based on"}
        word="version"
        noun="version it is based on"
        value={null}
        choices={versionChoices(basisChoices(draft.doc, version.key))}
        emptyText="None"
        onPick={(key) => (key === null ? undefined : draft.update((d) => addBasis(d, version.key, key)))}
        onNew={(typed) =>
          draft.update((d) => {
            const made = addVersion(d, version.versionOf);
            return addBasis(typed === "" ? made.doc : patchVersion(made.doc, made.key, { name: typed }), version.key, made.key);
          })
        }
      />
    </div>
  );
}

/** The versions this one is based on, each with × to take it off. */
function BasisList({ draft, version, byKey }: Pick<VersionProps, "draft" | "version"> & { byKey: ReadonlyMap<string, VersionDraft> }) {
  const shown = version.basedOn.filter((b) => !b.removed);
  return (
    <>
      {shown.map((basis) => {
        const target = byKey.get(basis.basedOnKey);
        const name = target ? versionName(target) : "another version";
        return (
          <span key={basis.key} className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-0.5 text-small">
            {name}
            <IconAction icon="remove" words={`Remove based on ${name}`} disabled={false} onClick={() => draft.update((d) => removeBasis(d, version.key, basis.key))} />
          </span>
        );
      })}
    </>
  );
}

/** Where the words are taken from (HSA-366): a book with its page, or his performances, cited as recordings. */
export function WordsFrom(props: FactProps) {
  const { version, set } = props;
  return (
    <>
      <Segmented
        label="Words taken from"
        options={WORDS_FROM_OPTIONS}
        value={version.wordsFrom}
        onChange={(v) => set({ wordsFrom: v as VersionFields["wordsFrom"] })}
        after={<CiteMark {...citeProps(props)} aspect="VERSION_WORDING" />}
      />
      {version.wordsFrom === "BOOK" ? (
        <>
          {/* No "+ New": the lyric draft makes new sources for citations only. */}
          <RecordPicker kind="source" label="Book" value={version.wordsSource} emptyText="No book picked yet" onChange={(choice) => set({ wordsSource: choice ? { id: choice.id, label: choice.label } : null })} />
          <TextLine label="Page" value={version.wordsPlace} placeholder="as written, e.g. p. 12" onChange={(wordsPlace) => set({ wordsPlace })} />
        </>
      ) : null}
      {version.wordsFrom === "PERFORMANCES" ? <LineHint>Cite his performances with the wording&apos;s cite mark: a recording, with &quot;set n, row n&quot; as the place.</LineHint> : null}
    </>
  );
}
