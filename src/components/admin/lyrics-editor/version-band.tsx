"use client";

import { useId, useState, type ReactNode } from "react";
import { CiteForm } from "@/components/admin/citations/cite-form";
import { MarkWord } from "@/components/admin/drafts/marks";
import { LyricRecordPanel } from "./lyric-record-panel";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { HowSure } from "@/components/admin/ui/choice-select";
import { Line, LineHint, Segmented } from "@/components/admin/ui/compact";
import { TextLink } from "@/components/admin/ui/components";
import { IconDelete } from "@/components/admin/ui/icon-delete";
import { BUTTON_CLASS, COMPACT_CHOICE_CLASS, COMPACT_CHOICE_INPUT_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { CITED_FACTS } from "@/lib/citations/cite";
import { VERSION_OF_OPTIONS } from "@/lib/data/wording/passages";
import { deleteRefusal, patchVersion, removeVersion, restoreVersion, versionName, type VersionFields } from "@/lib/lyrics/draft";
import { dateBoxPreview } from "@/lib/partial-date";
import { citeProps, versionRecordName, type VersionProps } from "./version-cite";
import { BasedOn, ChangedBy, EvidenceKind, FirstKnownFrom, TextLine, WordsFrom } from "./version-facts";
import { VariantList, type VariantOpen } from "./variant-list";
import { VersionPlaces } from "./version-places";

const BAND_HEADING = "text-label font-semibold uppercase tracking-wide text-muted";

/** One band of the version: a small heading, then its facts. */
function Band({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-line pt-3">
      <h3 id={id} className={BAND_HEADING}>
        {label}
      </h3>
      {children}
    </section>
  );
}

/** The version's ⋯: cite the whole version, and delete it. Delete waits, with its reason, while a row, place or variant uses it. */
function VersionMenu(props: VersionProps & { onCite: () => void }) {
  const { draft, version, data, locked, onCite } = props;
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const reasonId = useId();
  const name = versionName(version);
  const refusal = version.id === null ? null : deleteRefusal(data.versions.find((v) => v.id === version.id)?.uses);
  return (
    <div className="relative ml-auto">
      <button type="button" aria-expanded={open} aria-controls={menuId} aria-label={`More for version ${name}`} className={`${TEXT_BUTTON_CLASS} no-underline`} disabled={locked} onClick={() => setOpen((o) => !o)}>
        ⋯
      </button>
      {open ? (
        <div id={menuId} className="absolute right-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-card border-2 border-ink bg-paper p-2 shadow-card">
          {version.id === null ? (
            <p className={HINT_CLASS}>Save the version first: a citation hangs from a saved record.</p>
          ) : (
            <button
              type="button"
              className={`${TEXT_BUTTON_CLASS} self-start`}
              onClick={() => {
                setOpen(false);
                onCite();
              }}
            >
              Cite the whole version…
            </button>
          )}
          <span className="flex items-center gap-2">
            <IconDelete
              words={`Delete version ${name}`}
              disabled={refusal !== null || locked}
              reasonId={refusal ? reasonId : undefined}
              onClick={() => {
                setOpen(false);
                draft.update((d) => removeVersion(d, version.key));
              }}
            />
            <span aria-hidden="true" className="text-small">
              Delete version
            </span>
          </span>
          {refusal ? (
            <p id={reasonId} className={HINT_CLASS}>
              {refusal}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The cite form of the whole version, from its ⋯, under its heading. */
function WholeCite({ props, onClose }: { props: VersionProps; onClose: () => void }) {
  const cite = citeProps(props);
  return (
    <section aria-label={`Citations of ${cite.name}`} className="flex flex-col gap-3 rounded-card border-2 border-ink p-3">
      <CiteForm {...cite} aspects={CITED_FACTS.version} />
      <button type="button" className="self-start underline" onClick={onClose}>
        Close the citations of {cite.name}
      </button>
    </section>
  );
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

/**
 * The opened version, in the centre of the lyric page (HSA-369): its facts in bands, each with its
 * cite mark, then its record panel and footer. Every change goes into the page's draft.
 */
export function VersionBand({ variantOpen, ...props }: VersionProps & { variantOpen: VariantOpen }) {
  const { data, draft, version, marks, locked } = props;
  const [citing, setCiting] = useState(false);
  const headingId = useId();
  if (version.removed) return <DeletedVersion {...props} />;
  const set = (patch: Partial<VersionFields>) => draft.update((d) => patchVersion(d, version.key, patch));
  const facts = { ...props, set };
  const name = versionRecordName(version);
  const preview = dateBoxPreview(version);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card border-2 border-gold-darker p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id={headingId} className="text-lg font-semibold">
          {versionName(version)}
        </h2>
        <MarkWord kind={marks.get(version.key)} />
        <VersionMenu {...props} onCite={() => setCiting(true)} />
      </div>
      {citing ? <WholeCite props={props} onClose={() => setCiting(false)} /> : null}

      <Band label="Version">
        <TextLine label="Name" required value={version.name} onChange={(v) => set({ name: v })} hint={version.name.trim() === "" ? <LineHint>A version needs a name.</LineHint> : undefined} />
        <TextLine label="Name on the setlist" value={version.displayName} placeholder="same as the name" onChange={(v) => set({ displayName: v })} />
        <Segmented label="Of the" options={VERSION_OF_OPTIONS} value={version.versionOf} onChange={(v) => set({ versionOf: v as VersionFields["versionOf"] })} />
        <TextLine
          label="Date"
          value={version.date}
          placeholder="e.g. 1977"
          onChange={(date) => set({ date })}
          after={<HowSure label="How sure of the date" value={version.dateCertainty} onChange={(v) => set({ dateCertainty: v })} />}
          hint={version.date.trim() === "" ? undefined : <LineHint>{"error" in preview ? preview.error : `Reads: ${preview.text}`}</LineHint>}
        />
        <TextLine label="Date as written" value={version.dateAsWritten} onChange={(dateAsWritten) => set({ dateAsWritten })} />
      </Band>

      <Band label="Where from">
        <FirstKnownFrom {...facts} />
        <ChangedBy {...facts} />
        <EvidenceKind {...facts} />
        <BasedOn {...props} />
      </Band>

      {version.versionOf === "WORDS" ? (
        <Band label="Wording">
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
          <CarriedBy {...props} />
        </Band>
      ) : null}

      {version.versionOf === "WORDS" ? (
        <Band label="Places">
          <VersionPlaces {...props} />
        </Band>
      ) : null}

      {version.versionOf === "WORDS" ? (
        <Band label="Variants of this version">
          <VariantList {...props} open={variantOpen} />
        </Band>
      ) : null}

      <Band label="Notes, mentions and changes">
        <LyricRecordPanel data={data} draft={draft} recordKey={version.key} name={name} changesHeading="Changes to this version" marks={marks} locked={locked} />
        <RecordFooter name={name} value={version} pending={locked} onChange={(patch) => set(patch)} />
      </Band>
    </section>
  );
}
