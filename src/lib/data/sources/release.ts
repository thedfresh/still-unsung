/**
 * Which sources are releases (items 177, 211 and 213): a recording put out for sale or streaming.
 * A public segment that cites a public release is a released song of its show: the show page names
 * the release in its Recordings card and in a numbered note on the song. Pure.
 */
import { ALBUM_KIND } from "./album";

/** The source kinds of a release, by name: Hunter's own albums, the release of one show, a compilation. */
export const RELEASE_KINDS = [ALBUM_KIND, "show recording", "compilation"] as const;

/** True for the kind of a release, by the kind's name. A source with no kind is not one. */
export const isReleaseKind = (kindName: string | null | undefined): boolean => (RELEASE_KINDS as readonly string[]).includes(kindName ?? "");
