/**
 * The membership module (HSA-301): who is in a lineup and who sang. The rules
 * are pure and live in `src/lib/membership/` (`lineupState`, `memberCovers`, `singersOf`); the
 * lineup of a person across shows is `appearancesOf` in `src/lib/people/appearances.ts`, which
 * calls the same `memberCovers`. This folder reads what the rules need, gives a show page its
 * derived singers (`show-singers.ts`), answers "sang at", and says who sang and who played each
 * performance of the song list (`performers.ts`).
 */
export { bandMemberCounts } from "./members";
export { performersOf, type Performers } from "./performers";
export { sangAt, type SangAtRow } from "./sang";
export { defaultSingersOf } from "./singers";
export { singersForSegment, type ShowSingerContext, type SingerFacts } from "./show-singers";
