"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { CiteForm } from "@/components/admin/citations/cite-form";
import { addCitation, editCitation, removeCitation, type PanelCitation } from "@/lib/citations/cite";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { EvidenceChoice } from "@/lib/evidence-choice";
import { newPeopleOf, newPersonNamed, type PersonPick } from "@/lib/people/new-person";
import { newSourceNamed, newSourcesOf, type SourcePick } from "@/lib/sources/new-source";
import { newKey } from "./controls";

/**
 * The one cite form of the record editors (HSA-454): the show editor's `CiteForm`, tied to a
 * list of the draft's citations. It finds a source or a person by name, makes a new one ("+ new
 * source", "+ new person"), and off a show finds a recording by the date of its show.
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

/** The facts a record's cite form offers: the whole record first, then each aspect the record kind has. */
export const citedAspects = (aspects: ReadonlyArray<readonly [string, string]>): Array<string | null> => aspects.map(([value]) => (value === "" ? null : value));

/**
 * The cite form of one record, or of a part of a record (a place's name, a band's member). `rows`
 * are its citations; `change` edits them in the draft. `name` says which record in the labels.
 */
export function RecordCite({ name, aspects, rows, change, pending = false }: { name: string; aspects: readonly (string | null)[]; rows: readonly PanelCitation[]; change: (edit: (rows: PanelCitation[]) => PanelCitation[]) => void; pending?: boolean }) {
  const ties = useContext(CiteTiesContext);
  if (!ties) throw new Error("A cite form of a record editor needs CiteTiesProvider.");
  const newSources = () => newSourcesOf(ties.citations.filter((c) => !c.removed).map((c) => ({ id: c.sourceId, label: c.sourceTitle ?? "" })));
  const newPeople = () => [...newPeopleOf(ties.citations.filter((c) => !c.removed).map((c) => ({ id: c.contributorId, label: c.contributorName ?? "" }))), ...ties.people];
  return (
    <CiteForm
      name={name}
      aspects={aspects}
      citations={rows}
      evidence={ties.evidence}
      recent={ties.recent}
      recordings={[]}
      offShow
      pending={pending}
      makeSource={(title) => newSourceNamed(title, newSources(), ties.made.sources)}
      makePerson={(person) => newPersonNamed(person, newPeople(), ties.made.people)}
      onAdd={(aspect, values) => change((list) => addCitation(list, newKey("cite"), aspect, values))}
      onEdit={(key, values) => change((list) => editCitation(list, key, values))}
      onRemove={(key, removed) => change((list) => removeCitation(list, key, removed))}
    />
  );
}
