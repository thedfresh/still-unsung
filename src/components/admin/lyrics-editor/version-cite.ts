"use client";

import type { ChangeKind } from "@/lib/changes/draft-change";
import { addCitation, editCitation, removeCitation, type CitationValues } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { patchPanel, versionName, type LyricsDoc, type LyricsEditData, type VersionDraft } from "@/lib/lyrics/draft";
import { newPeopleOf, newPersonNamed } from "@/lib/people/new-person";
import { newSourceNamed, newSourcesOf } from "@/lib/sources/new-source";
import type { LyricsDraft } from "./use-lyrics-draft";

/** What every part of the opened version receives. */
export interface VersionProps {
  data: LyricsEditData;
  draft: LyricsDraft;
  version: VersionDraft;
  recent: RecentEvidence[];
  marks: ReadonlyMap<string, ChangeKind>;
  /** True while the review is open or a save runs: the form is locked. */
  locked: boolean;
}

/** The record in words, for labels and titles: `version "Test words"`. */
export const versionRecordName = (version: VersionDraft): string => `version "${versionName(version)}"`;

/** The live citations of every panel of the page: the new sources and people they name are not made twice. */
const citationsOf = (doc: LyricsDoc) => Object.values(doc.panels).flatMap((panel) => panel.citations.filter((c) => !c.removed));

/** The cite form's ties to the draft, for the opened version. A new version has none until it saves. */
export const citeProps = (props: VersionProps) => recordCiteProps(props, props.version.key, versionRecordName(props.version));

/** The cite form's ties to the draft, for one record of the page by its key: a version, or a variant (HSA-371). */
export function recordCiteProps({ draft, recent, data, locked }: Pick<VersionProps, "draft" | "recent" | "data" | "locked">, key: string, name: string) {
  const onPanel = (change: Parameters<typeof patchPanel>[2]) => draft.update((d) => patchPanel(d, key, change));
  const made = draft.madeNew;
  return {
    name,
    citations: draft.doc.panels[key]?.citations,
    evidence: draft.evidence,
    recent,
    recordings: data.recordings,
    pending: locked,
    makeSource: made ? (title: string) => newSourceNamed(title, newSourcesOf(citationsOf(draft.doc).map((c) => ({ id: c.sourceId, label: c.sourceTitle ?? "" }))), made.sources) : undefined,
    makePerson: made ? (person: string) => newPersonNamed(person, newPeopleOf(citationsOf(draft.doc).map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" }))), made.people) : undefined,
    onAdd: (aspect: string | null, values: CitationValues) => onPanel((p, newKey) => ({ ...p, citations: addCitation(p.citations, newKey("cite"), aspect, values) })),
    onEdit: (key: string, values: CitationValues) => onPanel((p) => ({ ...p, citations: editCitation(p.citations, key, values) })),
    onRemove: (key: string, removed: boolean) => onPanel((p) => ({ ...p, citations: removeCitation(p.citations, key, removed) })),
  };
}
