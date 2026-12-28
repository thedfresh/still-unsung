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

/**
 * True when an address names this machine or a private network: "localhost", a name with no dot,
 * ".local" and ".internal" names, and a private, loopback or link-local IP number. The check never
 * asks for one, as a stored address or as the target of a redirect. (A public name that points to
 * a private IP number is not caught here: the check reads no page, so it learns nothing from it.)
 */
export function isPrivateAddress(address: string): boolean {
  let host: string;
  try {
    host = new URL(address).hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  } catch {
    return true;
  }
  if (host.includes(":")) {
    // IPv6: loopback, unspecified, unique local (fc00::/7), link-local (fe80::/10), and IPv4 inside IPv6.
    return host === "::1" || host === "::" || /^f[cd]/.test(host) || /^fe[89ab]/.test(host) || /^::ffff:/.test(host);
  }
  const parts = host.split(".");
  if (parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part))) {
    const [a, b] = parts.map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  // A single number or a name with no dot is not a public site.
  return parts.length < 2 || /^\d+$/.test(parts[parts.length - 1]) || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal");
}

/** The address a check asks for: a secure or plain web address, with no "#" part. Null for anything else, and for a private address. */
export function checkableAddress(text: string | null | undefined): string | null {
  if (!text) return null;
  try {
    const url = new URL(text.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (isPrivateAddress(url.toString())) return null;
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
