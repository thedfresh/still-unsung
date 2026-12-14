"use client";

import { useState } from "react";
import { ChangeItem } from "@/components/admin/record-panel/record-panel";
import { TextLink } from "@/components/admin/ui/components";
import { MoreMenu } from "@/components/admin/ui/row-menu";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import { RenditionVariantForm } from "./rendition-variant-form";
import { HINT_CLASS, TEXT_BUTTON_CLASS } from "@/components/admin/ui/styles";
import { Modal } from "@/components/admin/ui/modal";
import { RecordGroup } from "@/components/admin/ui/record-group";
import { countPart, summaryWords } from "@/lib/data/wording/record-groups";
import { versionName, type LyricsDoc, type LyricsEditData, type VersionDraft } from "@/lib/lyrics/draft";
import { storedVariantOf, variantName, variantsOf } from "@/lib/lyrics/draft-variants";

interface VariedProps {
  data: LyricsEditData;
  doc: LyricsDoc;
  version: VersionDraft | null;
  /** Open a variant in place, under its version. */
  onOpenVariant: (key: string) => void;
}

/** The variants of the opened version, each with the rows that tick it by show date (HSA-371). A name opens the variant. */
function VersionVariants({ data, doc, version, onOpenVariant }: VariedProps & { version: VersionDraft }) {
  const variants = variantsOf(doc, version.key).filter((variant) => !variant.removed);
  return (
    <section aria-label={`Variants of ${versionName(version)}`} className="flex flex-col gap-2">
      <h2 className="font-semibold">Variants of {versionName(version)}</h2>
      {variants.length === 0 ? (
        <p className={HINT_CLASS}>No variant of this version yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {variants.map((variant) => {
            const stored = storedVariantOf(variant, data.variants);
            return (
              <li key={variant.key} className="flex flex-col text-small">
                <button type="button" className={`${TEXT_BUTTON_CLASS} self-start text-left`} onClick={() => onOpenVariant(variant.key)}>
                  {variantName(variant)}
                </button>
                <span className={HINT_CLASS}>{stored ? stored.usedAtWords : "new, not saved yet"}</span>
                {stored?.usedAt.map((row) => (
                  <span key={row.segmentId} className={HINT_CLASS}>
                    {row.line}
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** What the side panel's "Make a variant" form needs from the page (HSA-374). */
export interface ConvertContext {
  evidence: EvidenceChoice;
  setEvidence: (choice: EvidenceChoice) => void;
  recent: RecentEvidence[];
}

/**
 * The renditions of the work's rows, by show date, each linked to its row in the show editor
 * (HSA-371). Each has a ⋯ with "Make a variant…" (HSA-374), which opens the form under it.
 */
function Renditions({ data, convert, unsaved }: { data: LyricsEditData; convert: ConvertContext; unsaved: boolean }) {
  const [converting, setConverting] = useState<number | null>(null);
  return (
    <section aria-label="Renditions, by show date" className="flex flex-col gap-2">
      <h2 className="font-semibold">Renditions, by show date</h2>
      {data.renditions.length === 0 ? (
        <p className={HINT_CLASS}>No rendition yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.renditions.map((rendition) => (
            <li key={rendition.id} className="flex flex-col gap-1 text-small">
              <span className="flex items-start gap-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <TextLink href={rendition.href}>{rendition.line}</TextLink>
                  <span className={HINT_CLASS}>{rendition.description}</span>
                </span>
                <MoreMenu name={`the rendition ${rendition.line}`} items={[{ label: "Make a variant…", onSelect: () => setConverting(rendition.id) }]} />
              </span>
              {converting === rendition.id ? <RenditionVariantForm renditionId={rendition.id} {...convert} unsaved={unsaved} onClose={() => setConverting(null)} /> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Where it varied": the opened version's variants, then the renditions. */
function WhereItVaried({ convert, unsaved, ...props }: VariedProps & { convert: ConvertContext; unsaved: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      {props.version ? <VersionVariants {...props} version={props.version} /> : <p>Open a version to see its variants.</p>}
      <Renditions data={props.data} convert={convert} unsaved={unsaved} />
    </div>
  );
}

/**
 * The History box of the lyric page (HSA-517): the newest changes of the work and its versions,
 * each with Undo. The header's ⋯ menu opens it. Undo waits while the draft has unsaved changes.
 */
export function LyricsHistory({ data, leave, unsaved, onClose }: { data: LyricsEditData; leave: () => void; unsaved: boolean; onClose: () => void }) {
  return (
    <Modal title="Saved changes to these versions" onClose={onClose}>
      {data.history.length === 0 ? (
        <p>No changes saved yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {data.history.map((line) => (
            <ChangeItem key={line.changesetId} line={line} leave={leave} unsaved={unsaved} />
          ))}
        </ul>
      )}
    </Modal>
  );
}

/**
 * "Where it varied" (HSA-369, HSA-517), a group of the lyric page: the variants of the opened
 * version and the renditions (HSA-371). It starts as a summary, as every group does.
 */
export function WhereItVariedGroup({ unsaved, convert, ...props }: VariedProps & { unsaved: boolean; convert: ConvertContext }) {
  const variants = props.version ? variantsOf(props.doc, props.version.key).filter((variant) => !variant.removed).length : 0;
  const summary = summaryWords([countPart("Variants of the open version", variants), countPart("Renditions", props.data.renditions.length)]);
  return (
    <RecordGroup id="where-it-varied" title="Where it varied" summary={summary} changes={["variants", ...props.doc.variants.map((v) => `panels.${v.key}`)]}>
      <WhereItVaried {...props} convert={convert} unsaved={unsaved} />
    </RecordGroup>
  );
}
