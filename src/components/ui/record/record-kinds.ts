/**
 * The record types that have a record page: the list page it belongs to, its name in words, and
 * the word of its page title. A person has no list page: a person page belongs to the bands.
 */
export const RECORD_KINDS = {
  Band: { list: { name: "Bands", path: "/bands" }, noun: "Band", titleWord: "bands" },
  Person: { list: { name: "Bands", path: "/bands" }, noun: "Person", titleWord: "people" },
  Place: { list: { name: "Places", path: "/places" }, noun: "Place", titleWord: "places" },
  Work: { list: { name: "Songs", path: "/songs" }, noun: "Song", titleWord: "songs" },
} as const;

export type RecordKind = keyof typeof RECORD_KINDS;
