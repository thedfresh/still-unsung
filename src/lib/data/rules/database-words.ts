/**
 * The rules the database holds itself (architecture 3.2, last paragraph), in plain words. When
 * the database refuses a row, the save names the edit and says which rule, never the SQL.
 */
const DATE_SHAPE = "the date is not a date: a month is 1 to 12, a day 1 to 31, and a day needs its month.";
const DATED = ["shows", "lineup_entries", "periods", "works", "versions", "references"];

const WORDS: Record<string, string> = {
  ...Object.fromEntries(DATED.map((table) => [`${table}_date_shape_check`, DATE_SHAPE])),
  lineup_entries_one_level_check: "a lineup entry belongs to exactly one of a band, a show, a set or a segment.",
  lineup_entries_dates_band_only_check: "member dates go only on a band's lineup entries.",
  bill_entries_one_act_check: "a bill row names exactly one act: a band or a person.",
  credits_one_target_check: "a credit is for exactly one of a work or a version.",
  citations_evidence_check: "a citation names a source, a recording or a contributor.",
  changesets_evidence_check: "a change names its evidence, or says it is own knowledge.",
  backlinks_one_from_check: "a backlink comes from exactly one note or guide page.",
  backlinks_one_to_check: "a backlink goes to exactly one record or address.",
  passages_motif_key_check: "a motif has a motif key, and only a motif has one.",
  places_parent_not_self_check: "a place cannot sit inside itself.",
  version_bases_not_self_check: "a version cannot be based on itself.",
  versions_first_known_from_check: "a version is first known from a person or a band, not both.",
  variants_first_known_from_check: "a variant is first known from a person or a band, not both.",
  renditions_first_known_from_check: "a rendition is first known from a person or a band, not both.",
  shows_placeNameId_placeId_fkey: "a show's place name is one of its own place's names.",
};

/** Required columns, by name, when the database refuses an empty one. */
const REQUIRED: Record<string, string> = {
  showTypeId: "a show has a show type.",
  setTypeId: "a set has a set type.",
};

/** The text of a database error: its message and its details. */
function errorText(err: unknown): string {
  if (!(err instanceof Error)) return "";
  return `${err.message} ${JSON.stringify((err as { meta?: unknown }).meta ?? "")}`;
}

/** The rule a database error broke, in plain words; null when it is not one of them. */
export function databaseWords(err: unknown): string | null {
  const text = errorText(err);
  for (const [name, words] of Object.entries(WORDS)) if (text.includes(name)) return words;
  if (/null|not-null|P2011/i.test(text)) {
    for (const [column, words] of Object.entries(REQUIRED)) if (text.includes(column)) return words;
  }
  return null;
}
