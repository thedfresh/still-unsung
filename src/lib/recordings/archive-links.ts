// How a recording's Live Music Archive links read on the show page (user, 2026-12-08).

/** The link system of the Live Music Archive's items (archive.org/details/<identifier>). */
export const ARCHIVE_LINK_SYSTEM = "Live Music Archive";

/** The link system of a recording's etree ID (db.etree.org/shn/<id>). */
export const ETREE_LINK_SYSTEM = "EtreeDB";

/** The link systems of a video's ID (vimeo.com/<number>, youtube.com/watch?v=<id>). */
export const VIMEO_LINK_SYSTEM = "Vimeo";
export const YOUTUBE_LINK_SYSTEM = "YouTube";

/** The words of the 24-bit copy's link, beside the main item's name. */
export const FLAC_24_LABEL = "FLAC 24";

/**
 * The label of each link, in order. A Live Music Archive link reads as the item's name (its
 * identifier). The import stores the 16-bit item first and its 24-bit copy second (HSA-465), so a
 * later archive link of the same recording reads "FLAC 24". Any other link reads as its system.
 */
export function recordingLinkLabels(links: ReadonlyArray<{ system: string; value: string }>): string[] {
  let archiveSeen = false;
  return links.map((link) => {
    if (link.system !== ARCHIVE_LINK_SYSTEM) return link.system;
    const label = archiveSeen ? FLAC_24_LABEL : link.value;
    archiveSeen = true;
    return label;
  });
}

/** The Live Music Archive's own player for an item, with its track list, to show inside a page. */
export function archivePlayerAddress(item: string): string {
  return `https://archive.org/embed/${encodeURIComponent(item)}?playlist=1`;
}
