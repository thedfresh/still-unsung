/** The Auth.js session cookie: the secure name is used over HTTPS. */
export const SESSION_COOKIES = ["__Secure-authjs.session-token", "authjs.session-token"] as const;

/**
 * True when a `Cookie` header carries a session cookie. It does not check the session: a page that
 * must never be shared with a curator (a stored part of a page, HSA-614, HSA-632) treats every such request as
 * signed in.
 */
export function hasSessionCookie(cookieHeader: string | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(";").some((part) => (SESSION_COOKIES as readonly string[]).includes(part.split("=")[0].trim()));
}
