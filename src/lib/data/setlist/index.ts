/**
 * The setlist module (architecture 2.10, HSA-294): a show's segments as flat rows, with no
 * containers (item 148). `flatRows` reads the rows of one set and `runs` finds the stretches of
 * joined rows. Visibility comes from `visibleWhere` in the queries. The number and the "heard"
 * mark of each row come from the counting module's `countedIn`.
 */
export { flatRows, groupNotes, structureBySet, type SegmentParts } from "./rows";
export { forShow, type SetRows } from "./for-show";
export { runs } from "./runs";
export { improvisedPieces, type ImprovisedPiece } from "./pieces";
