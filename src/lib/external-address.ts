/**
 * The web address of a record's ID in an outside system: the link system's template with the
 * value put in (HSA-657). The public pages and the link check both build an address here, so
 * the check asks for the address that a reader opens.
 */
export function externalAddress(urlTemplate: string | null, value: string): string {
  return (urlTemplate ?? "").replace("{value}", encodeURIComponent(value));
}
