// Stand-in for "next/headers" in the plain public server: the headers of the request that runs now,
// so `pageMetadata` and `siteOriginFromHeaders` work as in Next.js. Read only.
import { currentRequest } from "@/public-server/request-context";

export async function headers(): Promise<Headers> {
  return currentRequest()?.headers ?? new Headers();
}

/** The request's cookies, read only. A public page reads no session (CONVENTIONS section 10). */
export async function cookies() {
  const pairs = (currentRequest()?.headers.get("cookie") ?? "")
    .split(";")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const at = part.indexOf("=");
      return at < 0 ? { name: part, value: "" } : { name: part.slice(0, at), value: decodeURIComponent(part.slice(at + 1)) };
    });
  return {
    get: (name: string) => pairs.find((pair) => pair.name === name),
    getAll: () => pairs,
    has: (name: string) => pairs.some((pair) => pair.name === name),
  };
}
