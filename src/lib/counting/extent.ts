/** Only part of the song was performed. Not a fragment or an aborted song: a partial song still counts as played. */
export function isPartial(extent: string): boolean {
  return extent === "PARTIAL";
}
