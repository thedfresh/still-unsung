"use client";

import { createContext, useContext, useState, type ReactNode, type Ref, type RefObject } from "react";
import type { CiteProps } from "@/components/admin/citations/cite-form";
import { CiteMark, type CiteMarkHandle } from "@/components/admin/citations/cite-mark";
import { addCitation, editCitation, removeCitation, type PanelCitation } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import { newPeopleOf, newPersonNamed, type PersonPick } from "@/lib/people/new-person";
import { newSourceNamed, newSourcesOf, type SourcePick } from "@/lib/sources/new-source";
import { newKey } from "./controls";

/**
 * The one cite form of the record editors (HSA-454): the show editor's `CiteForm`, tied to a
 * list of the draft's citations. It finds a source or a person by name, makes a new one ("+ new
 * source", "+ New person"), and off a show finds a recording by the date of its show.
 */

/** What every cite form of one record editor shares: the user's recent evidence, the draft's evidence, and the new records the draft names. */
interface CiteTies {
  recent: readonly RecentEvidence[];
  evidence: EvidenceChoice;
  /** Every citation of the draft, whole record and parts: the new sources and people it names are not made twice. */
  citations: readonly PanelCitation[];
  /** New people the draft names outside its citations (a band's new member): the new people of a citation never take their IDs. */
  people: readonly PersonPick[];
  /** Every new record made in this session, so two forms never take one placeholder ID. */
  made: { sources: SourcePick[]; people: PersonPick[] };
}

const CiteTiesContext = createContext<CiteTies | null>(null);

/** Gives the cite forms inside an editor what they share. */
export function CiteTiesProvider({ recent, evidence, citations, people = [], children }: { recent: readonly RecentEvidence[]; evidence: EvidenceChoice; citations: readonly PanelCitation[]; people?: readonly PersonPick[]; children: ReactNode }) {
  // The lists are filled as new records are made, and are never read to draw anything.
  const [made] = useState<CiteTies["made"]>(() => ({ sources: [], people: [] }));
  return <CiteTiesContext.Provider value={{ recent, evidence, citations, people, made }}>{children}</CiteTiesContext.Provider>;
}

/**
 * The person for a typed name made outside a cite form (a member row, a credit row). `own` are the
 * new people the row's list already names. The citations' new people and the session's `made` list
 * are counted too, so one counter serves the whole draft and one name is one person.
 */
export function useNewPerson(): (name: string, own: readonly PersonPick[]) => PersonPick {
  const ties = useContext(CiteTiesContext);
  if (!ties) throw new Error("A new person of a record editor needs CiteTiesProvider.");
  return (name, own) => newPersonNamed(name, [...own, ...newPeopleOf(ties.citations.filter((c) => !c.removed).map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" })))], ties.made.people);
}

type Change = (edit: (rows: PanelCitation[]) => PanelCitation[]) => void;

/** The cite form's ties to one list of the draft's citations (a record's, or a part's). `rows` undefined: the part is not saved yet. */
function useCiteProps(name: string, rows: readonly PanelCitation[] | undefined, change: Change): Omit<CiteProps, "aspects"> {
  const ties = useContext(CiteTiesContext);
  if (!ties) throw new Error("A cite mark of a record editor needs CiteTiesProvider.");
  const newSources = () => newSourcesOf(ties.citations.filter((c) => !c.removed).map((c) => ({ id: c.sourceId, label: c.sourceTitle ?? "" })));
  const newPeople = () => [...newPeopleOf(ties.citations.filter((c) => !c.removed).map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" }))), ...ties.people];
  return {
    name,
    citations: rows,
    evidence: ties.evidence,
    recent: ties.recent,
    recordings: [],
    offShow: true,
    // The editor locks its form while a save is pending, so a mark is not used then.
    pending: false,
    makeSource: (title) => newSourceNamed(title, newSources(), ties.made.sources),
    makePerson: (person) => newPersonNamed(person, newPeople(), ties.made.people),
    onAdd: (aspect, values) => change((list) => addCitation(list, newKey("cite"), aspect, values)),
    onEdit: (key, values) => change((list) => editCitation(list, key, values)),
    onRemove: (key, removed) => change((list) => removeCitation(list, key, removed)),
  };
}

/**
 * The cite mark of one fact of a record, or of a part of a record (a place's name, a band's
 * member) (HSA-501). `rows` are the citations of the record or part; `change` edits them in the
 * draft. `rows` is undefined for a part not saved yet. `aspect` is the fact; null is the whole
 * record or part. `name` says which record in the labels.
 */
export function RecordCiteMark({
  name,
  aspect = null,
  context,
  rows,
  change,
  handle,
}: {
  name: string;
  aspect?: string | null;
  context?: string;
  rows: readonly PanelCitation[] | undefined;
  change: Change;
  /** Lets the row's ⋯ "Cite this row" act as a click on the mark. */
  handle?: Ref<CiteMarkHandle>;
}) {
  return <CiteMark {...useCiteProps(name, rows, change)} aspect={aspect} context={context} handle={handle} />;
}

/** The ID of the line that cites the record as a whole: the header's "Cite the whole …" scrolls to it. */
export const WHOLE_RECORD_CITE_ID = "whole-record-cite";

/** The record frame's hold on the whole record's mark: its ⋯ "Cite the whole …" acts as a click on the mark (HSA-516). */
export const WholeCiteHandle = createContext<RefObject<CiteMarkHandle | null> | null>(null);

/** The line of a record's first card that cites the record as a whole: "Sources of the band as a whole", then the mark. */
export function WholeRecordCite<D extends { citations: PanelCitation[] }>({ noun, draft, update }: { noun: string; draft: D; update: (change: (d: D) => D) => void }) {
  const handle = useContext(WholeCiteHandle);
  return (
    <p id={WHOLE_RECORD_CITE_ID} className="flex scroll-mt-40 flex-wrap items-center gap-2">
      <span>Sources of the {noun} as a whole</span>
      <DraftCiteMark name={`the ${noun}`} draft={draft} update={update} handle={handle ?? undefined} />
    </p>
  );
}

/** The mark for a record whose draft holds `citations` at its top (`draft.citations`). */
export function DraftCiteMark<D extends { citations: PanelCitation[] }>({ name, aspect = null, context, draft, update, handle }: { name: string; aspect?: string | null; context?: string; draft: D; update: (change: (d: D) => D) => void; handle?: Ref<CiteMarkHandle> }) {
  return <RecordCiteMark name={name} aspect={aspect} context={context} rows={draft.citations} change={(edit) => update((d) => ({ ...d, citations: edit(d.citations) }))} handle={handle} />;
}
