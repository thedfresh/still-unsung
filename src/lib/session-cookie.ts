/** The Auth.js session cookie: the secure name is used over HTTPS. */
export const SESSION_COOKIES = ["__Secure-authjs.session-token", "authjs.session-token"] as const;

/**
 * True when a `Cookie` header holds a session cookie with a value. It does not check the session:
 * the plain public server uses it to hand a curator's request to Next.js (HSA-605).
 */
export function hasSessionCookie(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(";").some((part) => {
    const at = part.indexOf("=");
    if (at < 0) return false;
    const name = part.slice(0, at).trim();
    return (SESSION_COOKIES as readonly string[]).includes(name) && part.slice(at + 1).trim() !== "";
  });
}
