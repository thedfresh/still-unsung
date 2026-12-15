/**
 * A moment as the admin and the agent read it (HSA-541): the date and the minute in UTC,
 * "2026-12-15 03:17 UTC". The change log, previews, drafts, tokens and the import rules use it.
 * A moment that came over the wire as text is read as a date first.
 */
export function utcMinute(at: Date | string): string {
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
