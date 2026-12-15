"use client";

import { useId, type ReactNode } from "react";
import { CiteMark } from "@/components/admin/citations/cite-mark";
import { markClass, MarkWord } from "@/components/admin/drafts/marks";
import { RecordFooter } from "@/components/admin/record-panel/record-footer";
import { Line, LineHint } from "@/components/admin/ui/compact";
import { TextLink } from "@/components/admin/ui/components";
import { BUTTON_CLASS, HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { SMALL_HEADING } from "@/components/ui/styles";
import { usedAtWords } from "@/lib/data/wording/passages";
import { versionName, type VariantDraft, type VariantFields } from "@/lib/lyrics/draft";
import {
  declareVariant,
  patchVariant,
  removeVariant,
  restoreVariant,
  storedVariantOf,
  variantDeleteRefusal,
  variantMoveLock,
  variantName,
  variantsOf,
  variantVersionChoices,
} from "@/lib/lyrics/draft-variants";
import { ListButton } from "@/components/admin/record-editor/controls";
import { ChoicePicker } from "@/components/admin/ui/choice-picker";
import { CancelClose } from "@/components/admin/ui/cancel-close";
import { DeleteWithReason, versionChoices } from "./lyric-controls";
import { LyricRecordPanel } from "./lyric-record-panel";
import { PromoteBar, PromoteTick, type PromoteTicking } from "./promote-ticks";
import { recordCiteProps, type VersionProps } from "./version-cite";
import { FirstKnownPicker, OriginPicker, TextLine } from "./version-facts";
import { VariantPassages } from "./variant-passages";

/** Which variant is open in place, kept by the page so the side panel and `?declare=1` can open one. */
export interface VariantOpen {
  key: string | null;
  set: (key: string | null) => void;
}

type VariantProps = VersionProps & { variant: VariantDraft };

/** A small heading inside the opened variant. */
function Part({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2 border-t border-line pt-2">
      <h4 id={id} className={SMALL_HEADING}>
        {label}
      </h4>
      {children}
    </section>
  );
}

/** "Of the version": the words version it belongs to. Locked, with the reason, while rows tick it (rule 29). */
function OfTheVersion({ data, draft, variant }: VariantProps) {
  const lock = variantMoveLock(variant, data.variants);
  const choices = versionChoices(variantVersionChoices(draft.doc));
  if (lock !== null) {
    const name = choices.find((choice) => choice.key === variant.versionKey)?.label ?? "the version";
    return (
      <Line label="Of the version" hint={<LineHint>{lock}</LineHint>}>
        <span className="text-small">{name}</span>
      </Line>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {/* No "+ New": a variant moves only to fix a wrong version, which is a stored one. */}
      <ChoicePicker label="Of the version" word="version" noun="version of the variant" value={variant.versionKey} choices={choices} emptyText="No version" clearable={false} onPick={(key) => (key === null ? undefined : draft.update((d) => patchVariant(d, variant.key, { versionKey: key })))} />
      <LineHint>Move it only to fix a variant filed on the wrong version.</LineHint>
    </div>
  );
}

/** "Used at": the rows that tick it, by show date, each linked to the row in the show editor; or "used at no show". */
function UsedAt({ data, variant }: VariantProps) {
  const rows = storedVariantOf(variant, data.variants)?.usedAt ?? [];
  if (rows.length === 0) return <p className={HINT_CLASS}>{usedAtWords(0)}</p>;
  return (
    <ul className="flex flex-col gap-1 text-small">
      {rows.map((row) => (
        <li key={row.segmentId}>
          <TextLink href={row.href}>{row.line}</TextLink>
        </li>
      ))}
    </ul>
  );
}

/** "Delete variant": a trash button, greyed out while rows tick it, with the rows in the save's own words. */
function DeleteVariant({ data, draft, variant, locked }: VariantProps) {
  const rows = storedVariantOf(variant, data.variants)?.usedAt ?? [];
  return (
    <DeleteWithReason
      words={`Delete variant ${variantName(variant)}`}
      label="Delete variant"
      refusal={variantDeleteRefusal(variant, data.variants)}
      locked={locked}
      onDelete={() => draft.update((d) => removeVariant(d, variant.key))}
    >
      {rows.map((row) => (
        <span key={row.segmentId}>{row.line}</span>
      ))}
      <span>Untick it on those rows first.</span>
    </DeleteWithReason>
  );
}

/** The opened variant, in place under its version: its facts, the passages it changes, where it is used, delete, and its record panel. */
function VariantPanel(props: VariantProps) {
  const { data, draft, variant, marks, locked } = props;
  const set = (patch: Partial<VariantFields>) => draft.update((d) => patchVariant(d, variant.key, patch));
  const name = `variant "${variantName(variant)}"`;
  const cite = recordCiteProps(props, variant.key, name);
  if (variant.removed) {
    return (
      <section aria-label={`Deleted: ${variantName(variant)}`} className="flex flex-col gap-2 rounded-card border-2 border-danger p-2">
        <p>The variant {variantName(variant)} goes when you save the draft.</p>
        <button type="button" disabled={locked} className={`${BUTTON_CLASS.secondary} self-start`} onClick={() => draft.update((d) => restoreVariant(d, variant.key))}>
          Undo the delete of {variantName(variant)}
        </button>
      </section>
    );
  }
  return (
    <section aria-label={`Variant ${variantName(variant)}`} className="flex flex-col gap-2 rounded-card border-2 border-gold-darker p-2">
      <TextLine label="Name" required value={variant.name} onChange={(v) => set({ name: v })} hint={variant.name.trim() === "" ? <LineHint>A variant needs a name.</LineHint> : undefined} />
      <OfTheVersion {...props} />
      <TextLine label="Description" value={variant.description} placeholder="what it changes, in a few words" onChange={(description) => set({ description })} />
      <Part label="Where from">
        <FirstKnownPicker value={variant.firstKnownFrom} onChange={(firstKnownFrom) => set({ firstKnownFrom })} after={<CiteMark {...cite} aspect="VARIANT_FIRST_KNOWN_FROM" />} makePerson={cite.makePerson} />
        <OriginPicker value={variant.origin} certainty={variant.originCertainty} onChange={set} cite={<CiteMark {...cite} aspect="VARIANT_ORIGIN" />} makePerson={cite.makePerson} />
      </Part>
      <Part label="Passages it changes">
        <VariantPassages draft={draft} marks={marks} locked={locked} variant={variant} />
      </Part>
      <Part label="Used at">
        <UsedAt {...props} />
      </Part>
      <DeleteVariant {...props} />
      {variant.id !== null && draft.doc.panels[variant.key] ? (
        <>
          <LyricRecordPanel data={data} draft={draft} recordKey={variant.key} name={name} changesHeading="Changes to this variant" marks={marks} locked={locked} />
          <RecordFooter name={name} value={variant} pending={locked} onChange={(patch) => set(patch)}>
            <span className={HINT_CLASS}>Public: the variant is listed, never its words.</span>
          </RecordFooter>
        </>
      ) : (
        <p className={HINT_CLASS}>A new variant has notes, mentions and citations once it is saved.</p>
      )}
    </section>
  );
}

/**
 * The variants of the opened words version (HSA-371), under its places: each with how many shows
 * tick it, opening in place. "+ Declare a variant" adds one; every change goes into the draft.
 */
export function VariantList({ promote, ...props }: VersionProps & { open: VariantOpen; promote?: PromoteTicking }) {
  const { data, draft, version, marks, locked, open } = props;
  const variants = variantsOf(draft.doc, version.key);
  return (
    <div className="flex flex-col gap-1">
      {variants.length === 0 ? <p className={HINT_CLASS}>No variant of this version yet.</p> : null}
      {promote ? <PromoteBar ticking={promote} locked={locked} /> : null}
      <ul aria-label={`Variants of ${versionName(version)}`} className="flex flex-col gap-1">
        {variants.map((variant) => {
          const opened = variant.key === open.key;
          const stored = storedVariantOf(variant, data.variants);
          return (
            <li key={variant.key} className={`flex flex-col gap-1 ${markClass(marks.get(variant.key))}`}>
              <span className="flex flex-wrap items-center gap-2">
                {/* HSA-376: a stored variant can be ticked to make a version from it. */}
                {promote && stored && !variant.removed ? <PromoteTick ticking={promote} variantId={stored.id} name={variantName(variant)} locked={locked} /> : null}
                <button type="button" aria-expanded={opened} className={`${TEXT_BUTTON_CLASS} text-left`} onClick={() => open.set(opened ? null : variant.key)}>
                  {variantName(variant)}
                </button>
                <span className={`${HINT_CLASS} text-small`}>· {stored ? stored.usedAtWords : "new"}</span>
                <MarkWord kind={marks.get(variant.key)} />
                {/* A variant this draft added: Cancel and × take it back out and close its card (HSA-555). */}
                {variant.id === null ? (
                  <CancelClose
                    cancelName={`Cancel the variant ${variantName(variant)}`}
                    closeWords={`Close the variant ${variantName(variant)} without saving`}
                    disabled={locked}
                    onCancel={() => {
                      draft.update((d) => removeVariant(d, variant.key));
                      if (opened) open.set(null);
                    }}
                  />
                ) : null}
              </span>
              {opened ? <VariantPanel {...props} variant={variant} /> : null}
            </li>
          );
        })}
      </ul>
      <ListButton
        label="Declare a variant"
        disabled={locked}
        onClick={() => {
          // One call: the new variant's key and the draft that holds it.
          const made = declareVariant(draft.doc, version.key);
          draft.update(() => made.doc);
          open.set(made.key);
        }}
      />
    </div>
  );
}
