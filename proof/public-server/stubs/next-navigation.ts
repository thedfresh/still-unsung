export class NotFound extends Error {}
export function notFound(): never { throw new NotFound("not found"); }
export function usePathname() { return "/"; }
export function useSearchParams() { return new URLSearchParams(); }
export function useRouter() { return { push() {}, replace() {}, refresh() {} }; }
export function unstable_rethrow() {}
export function redirect(): never { throw new Error("redirect not in proof"); }
