/**
 * Which sources are albums (items 177 and 208): the kind "album" is only Hunter's own albums. An
 * album is the one source with a page on the site, so it is the one source with a slug. Every other
 * source is cited by its own details and web address. Pure: the legacy import and the browser use it.
 */

/** The name of the source kind of Hunter's own albums. */
export const ALBUM_KIND = "album";

/** True for the kind of an album, by the kind's name. A source with no kind is not one. */
export const isAlbumKind = (kindName: string | null | undefined): boolean => kindName === ALBUM_KIND;
