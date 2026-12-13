/**
 * How the header of an admin record editor reads its facts (HSA-437): the pills under the name.
 * Pure: no database. The counts come from the counting module, never from the page.
 */

const showsText = (count: number) => `${count} ${count === 1 ? "show" : "shows"}`;

/** The public pill: whether readers see the record. */
export const publicPillWords = (readersSee: boolean): string => (readersSee ? "Public" : "Not public");

/** A work's pill: the shows with a segment of it, public or not. */
export const playedAtWords = (count: number): string => `Played at ${showsText(count)}`;

/** A person's pill: the shows where the lineup rules put the person on stage. */
export const appearedAtWords = (count: number): string => `On stage at ${showsText(count)}`;

/** A place's pill: the shows at the place and inside it. */
export const shownHereWords = (count: number): string => `${showsText(count)} here`;

/** A band's pill: the shows billed under the band. */
export const billedAtWords = (count: number): string => `Billed at ${showsText(count)}`;
