/**
 * The aspects of a record that a citation may support, by kind of record (item 42 a). A person
 * and a band have none: their citations support the whole record.
 */

export type PanelKind = "work" | "person" | "band" | "place" | "source";

const WHOLE: [string, string] = ["", "The whole record"];

export const CITATION_ASPECTS: Record<PanelKind, Array<[string, string]>> = {
  work: [WHOLE, ["WORK_CREDIT", "The credit"], ["WORK_DATE", "The date of the work"]],
  person: [WHOLE],
  band: [WHOLE],
  place: [WHOLE],
  source: [WHOLE],
};
