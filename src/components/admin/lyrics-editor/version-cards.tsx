"use client";

import { useState } from "react";
import { WholeCite as WholeCiteForm } from "@/components/admin/citations/cite-form";
import { MarkWord } from "@/components/admin/drafts/marks";
import { LyricRecordPanel } from "./lyric-record-panel";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { TextLink } from "@/components/admin/ui/components";
import { TrashIcon } from "@/components/admin/ui/icon-action";
import { Card } from "@/components/admin/ui/record-shell";
import { MoreMenu, type MenuItem } from "@/components/admin/ui/row-menu";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { CITED_FACTS } from "@/lib/citations/cite";
import { VERSION_OF_OPTIONS } from "@/lib/data/wording/passages";
import { deleteRefusal, patchVersion, removeVersion, restoreVersion, versionName, type VersionFields } from "@/lib/lyrics/draft";
import { dateBoxPreview } from "@/lib/partial-date";
import { citeProps, versionRecordName, type VersionProps } from "./version-cite";
import { BasedOn, ChangedBy, EvidenceKind, FirstKnownFrom, TextLine, WordsFrom } from "./version-facts";
import type { PromoteTicking } from "./promote-ticks";
import { VariantList, type VariantOpen } from "./variant-list";
import { VersionWords } from "./version-places";

/** The version's ⋯: cite the whole version, and delete it. Delete waits, with its reason, while a row, place or variant uses it. */
function VersionMenu(props: VersionProps & { onCite: () => void }) {
  const { draft, version, data, locked, onCite } = props;
  const name = versionName(version);
  const refusal = version.id === null ? null : deleteRefusal(data.versions.find((v) => v.id === version.id)?.uses);
  // A citation hangs from a saved record, so a new version has no "Cite" until its save.
  const items: MenuItem[] = [];
  if (version.id !== null) items.push({ label: "Cite the whole version…", onSelect: onCite });
  if (refusal === null) items.push({ label: "Delete", onSelect: () => draft.update((d) => removeVersion(d, version.key)), danger: { icon: <TrashIcon /> } });
  return (
    <span className="ml-auto flex items-center gap-2">
      {refusal ? <span className="max-w-64 text-small text-muted">{refusal}</span> : null}
      {items.length > 0 ? <MoreMenu name={`version ${name}`} items={items} disabled={locked} /> : null}
    </span>
  );
}

/** The cite form of the whole version, from its ⋯, in place of the version's bands. */
function WholeCite({ props, onClose }: { props: VersionProps; onClose: () => void }) {
  return <WholeCiteForm {...citeProps(props)} aspects={CITED_FACTS.version} onClose={onClose} />;
}

/** A stored version deleted in the draft: one strip with Undo. */
function DeletedVersion({ draft, version, locked }: VersionProps) {
  const name = versionName(version);
  return (
    <section aria-label={`Deleted: ${name}`} className="flex flex-col gap-2 rounded-card border-2 border-danger p-3">
      <h2 className="text-lg font-semibold">Deleted: {name}</h2>
      <p>The version goes when you save the draft.</p>
      <button type="button" disabled={locked} className={`${BUTTON_CLASS.secondary} self-start`} onClick={() => draft.update((d) => restoreVersion(d, version.key, draft.base))}>
        Undo the delete of {name}
      </button>
    </section>
  );
}

/** The sources that carry the version, read-only: a source's contents say which texts carry it. */
function CarriedBy({ data, version }: VersionProps) {
  const stored = version.id === null ? undefined : data.versions.find((v) => v.id === version.id);
  return (
    <Line label="Carried by">
      {stored && stored.carriedBy.length > 0 ? (
        stored.carriedBy.map((source) => (
          <TextLink key={`${source.sourceId}-${source.place ?? ""}`} href={`/admin/sources/${source.sourceId}`}>
            {source.label}
            {source.place ? `, ${source.place}` : ""}
          </TextLink>
        ))
      ) : (
        <span className={HINT_CLASS}>No source lists this version. A source&apos;s contents say which texts carry it.</span>
      )}
    </Line>
  );
}

type FactProps = VersionProps & { set: (patch: Partial<VersionFields>) => void };

/** The "Version" card: the name, the setlist name, what it is of and the date; its ⋯ cites or deletes the version. */
function VersionFactsCard({ onCite, ...facts }: FactProps & { onCite: () => void }) {
  const { version, marks, set } = facts;
  const preview = dateBoxPreview(version);
  return (
    <Card
      id="version-facts"
      title="Version"
      note={
        <span className="flex flex-wrap items-center gap-2">
          <MarkWord kind={marks.get(version.key)} />
          <VersionMenu {...facts} onCite={onCite} />
        </span>
      }
    >
      <TextLine label="Name" required value={version.name} onChange={(v) => set({ name: v })} hint={version.name.trim() === "" ? <LineHint>A version needs a name.</LineHint> : undefined} />
      <TextLine label="Name on the setlist" value={version.displayName} placeholder="same as the name" onChange={(v) => set({ displayName: v })} />
      <Segmented label="Of the" options={VERSION_OF_OPTIONS} value={version.versionOf} onChange={(v) => set({ versionOf: v as VersionFields["versionOf"] })} />
      <TextLine
        label="Date"
        value={version.date}
        placeholder="e.g. 1977"
        onChange={(date) => set({ date })}
        after={<HowSure fact="the date" value={version.dateCertainty} onChange={(v) => set({ dateCertainty: v })} />}
        hint={version.date.trim() === "" ? undefined : <LineHint>{"error" in preview ? preview.error : `Reads: ${preview.text}`}</LineHint>}
      />
      <TextLine label="How the source words the date" value={version.dateAsWritten} onChange={(dateAsWritten) => set({ dateAsWritten })} />
    </Card>
  );
}

/** The "Where it is from" card: who it is first known from, who changed it, the kind of evidence, and what it is based on. */
function WhereFromCard(facts: FactProps) {
  return (
    <Card id="version-where-from" title="Where it is from">
      <FirstKnownFrom {...facts} />
      <ChangedBy {...facts} />
      <EvidenceKind {...facts} />
      <BasedOn {...facts} />
    </Card>
  );
}

/** The "Wording" card of a words version: where the words come from, the two marks, and the sources that carry it. */
function WordingCard(facts: FactProps) {
  const { version, set } = facts;
  return (
    <Card id="version-wording" title="Wording">
      <WordsFrom {...facts} />
      <span className="flex flex-wrap gap-x-4">
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={version.wordingReviewed} onChange={(e) => set({ wordingReviewed: e.target.checked })} />
          Wording reviewed
        </label>
        <label className={COMPACT_CHOICE_CLASS}>
          <input type="checkbox" className={COMPACT_CHOICE_INPUT_CLASS} checked={version.wordingPublic} onChange={(e) => set({ wordingPublic: e.target.checked })} />
          Wording public: readers see the words
        </label>
      </span>
      <CarriedBy {...facts} />
    </Card>
  );
}

/**
 * The selected version in the panel (HSA-540), as open cards: its facts, where it is from and its
 * wording (sand), the words of its passages and its variants (teal), then its notes, mentions and
 * changes. Every change goes into the page's draft. The whole-version cite form takes the panel.
 */
export function VersionCards({ variantOpen, promote, ...props }: VersionProps & { variantOpen: VariantOpen; promote?: PromoteTicking }) {
  const { data, draft, version, marks, locked } = props;
  const [citing, setCiting] = useState(false);
  if (version.removed) return <DeletedVersion {...props} />;
  const set = (patch: Partial<VersionFields>) => draft.update((d) => patchVersion(d, version.key, patch));
  const facts = { ...props, set };
  const name = versionRecordName(version);
  const words = version.versionOf === "WORDS";
  return (
    <>
      {citing ? <WholeCite props={props} onClose={() => setCiting(false)} /> : null}
      <VersionFactsCard {...facts} onCite={() => setCiting(true)} />
      <WhereFromCard {...facts} />
      {words ? <WordingCard {...facts} /> : null}
      {words ? <VersionWords {...props} /> : null}
      {words ? (
        <Card id="version-variants" title="Variants of this version" kind="words" wide>
          <VariantList {...props} open={variantOpen} promote={promote} />
        </Card>
      ) : null}
      <Card id="version-notes" title="Notes, mentions and changes" kind="notes" wide>
        <LyricRecordPanel data={data} draft={draft} recordKey={version.key} name={name} changesHeading="Changes to this version" marks={marks} locked={locked} />
        <RecordFooter name={name} value={version} pending={locked} onChange={(patch) => set(patch)} />
      </Card>
    </>
  );
}
