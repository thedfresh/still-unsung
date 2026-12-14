/**
 * The membership module (HSA-301): who is in a lineup and who sang. The rules
 * are pure and live in `src/lib/membership/` (`lineupState`, `memberCovers`, `singersOf`); the
 * lineup of a person across shows is `appearancesOf` in `src/lib/people/appearances.ts`, which
 * calls the same `memberCovers`. This folder reads what the rules need, gives a show page its
 * derived singers (`show-singers.ts`) and answers "sang at".
 */
export { bandMemberCounts } from "./members";
export { sangAt, songsSungByShow, type SangAtRow, type SungSong } from "./sang";
export { defaultSingersOf } from "./singers";
export { singersByWork } from "./work-singers";
export { singersForSegment, type ShowSingerContext, type SingerFacts } from "./show-singers";
