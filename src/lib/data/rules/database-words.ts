/**
 * The rules the database holds itself (check constraints and unique keys), in plain words. When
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
  backlinks_one_from_check: "a backlink comes from exactly one note, guide page or page text.",
  backlinks_one_to_check: "a backlink goes to exactly one record or address.",
  passages_motif_key_check: "a motif has a motif key, and only a motif has one.",
  recordings_length_minutes_check: "a recording's length is a whole number of minutes, from 1 to 100000.",
  places_parent_not_self_check: "a place cannot sit inside itself.",
  version_bases_not_self_check: "a version cannot be based on itself.",
  versions_first_known_from_check: "a version is first known from a person or a band, not both.",
  variants_first_known_from_check: "a variant is first known from a person or a band, not both.",
  renditions_first_known_from_check: "a rendition is first known from a person or a band, not both.",
  sets_showId_position_key: "two sets of one show have the same position (save rule 9). Another save may have changed the show. Make a new preview.",
  segments_setId_sortKey_key: "two segments of one set have the same sort key (save rule 11). Another save may have changed the set. Make a new preview.",
  bill_entries_showId_position_key: "two bill rows of one show have the same position (save rule 16). Another save may have changed the show. Make a new preview.",
  shows_placeNameId_placeId_fkey: "a show's place name is one of its own place's names.",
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
  // A required value (a show's type) never reaches the database: the edits are checked first.
  return null;
}
