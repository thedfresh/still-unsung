/**
 * The shape of the outside links that the public site shows (HSA-657), and the one rule for what
 * counts as an address to check. The reads that find the links are in
 * `src/lib/data/link-check/collect.ts`.
 */

/** A record that holds a link: its kind and its ID, as the `Entity` row says. */
export interface LinkHolder {
  entityId: number;
  kind: string;
}

/** Each address to check, with the records that hold it. */
export type LinkMap = Map<string, LinkHolder[]>;

/** The address a check asks for: a secure or plain web address, with no "#" part. Null for anything else. */
export function checkableAddress(text: string | null | undefined): string | null {
  if (!text) return null;
  try {
    const url = new URL(text.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

/** Add a holder to an address. A bad address adds nothing; a holder counts once. */
export function addLink(map: LinkMap, address: string | null | undefined, holder: LinkHolder): void {
  const url = checkableAddress(address);
  if (!url) return;
  const holders = map.get(url) ?? [];
  if (!holders.some((known) => known.entityId === holder.entityId && known.kind === holder.kind)) holders.push(holder);
  map.set(url, holders);
}
