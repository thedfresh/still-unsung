// Stand-in for "next/navigation" in the plain public server. There is no client router: a link is
// a plain `<a href>`, and a page that cannot answer hands the request to Next.js.
import { currentRequest } from "@/public-server/request-context";

/**
 * Thrown by `notFound()` and `redirect()`: the plain server then forwards the request, so Next.js
 * answers it (its 404, its redirect, `src/proxy.ts`).
 */
export class ForwardToNext extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = "ForwardToNext";
  }
}

export function notFound(): never {
  throw new ForwardToNext("not found");
}

export function redirect(): never {
  throw new ForwardToNext("redirect");
}

export const permanentRedirect = redirect;

/** Next.js re-throws its own control errors with this; the plain server has none to keep apart. */
export function unstable_rethrow(): void {}

export function usePathname(): string {
  return currentRequest()?.url.pathname ?? "/";
}

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(currentRequest()?.url.search ?? "");
}

/** No client router in the page the server draws: a script that needs one moves with `location`. */
export function useRouter() {
  const go = (href: string) => window.location.assign(href);
  return { push: go, replace: go, refresh: () => window.location.reload(), back: () => window.history.back(), forward: () => window.history.forward(), prefetch: () => {} };
}
