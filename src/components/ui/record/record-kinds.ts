/** The record types that have a record page, each with its list page and its name in words. */
export const RECORD_KINDS = {
  Band: { list: { name: "Bands", path: "/bands" }, noun: "Band" },
  Person: { list: { name: "People", path: "/people" }, noun: "Person" },
  Place: { list: { name: "Places", path: "/places" }, noun: "Place" },
  Work: { list: { name: "Songs", path: "/songs" }, noun: "Song" },
} as const;

export type RecordKind = keyof typeof RECORD_KINDS;
