/**
 * The setlist module (HSA-294, HSA-295): a show's segments as flat rows, with no
 * containers (item 148). `flatRows` reads the rows of one set and `runs` finds the stretches of
 * joined rows. Visibility comes from `visibleWhere` in the queries. The counting mark of each row
 * comes from the counting module's `countedIn`; `numberSongs` numbers the rows from those marks,
 * and `compactSetlist` builds the short setlist of a show card from the numbers and the runs.
 */
export { flatRows, groupNotes, structureBySet, type SegmentParts } from "./rows";
export { forShow, type SetRows } from "./for-show";
export { runs } from "./runs";
export { improvisedPieces, type ImprovisedPiece } from "./pieces";
export { countSongs, fragmentEntry, isTalk, numberSongs, type FragmentEntry, type SongCount, type SongNumber } from "./numbers";
export { compactSetlist, type CompactSet, type CompactSetlist, type CompactSong } from "./compact";
export { STANDARD_MEDLEYS, medleyOf, type StandardMedley } from "./standard-medleys";
