/**
 * The one site origin for absolute addresses: canonical links, the cite block and the sitemap.
 * It is the configured `AUTH_URL` (SEO rules, question 5: never the request host). Only when it
 * is not set (a laptop) does the request's host stand in.
 */
export function siteOrigin(request: { host: string | null; proto: string | null }, authUrl = process.env.AUTH_URL): string {
  if (authUrl) return authUrl.replace(/\/+$/, "");
  const proto = request.proto === "https" ? "https" : "http";
  return `${proto}://${request.host ?? "localhost:3000"}`;
}

/** The origin from request headers (`host`, `x-forwarded-proto`). */
export function siteOriginFromHeaders(headers: Pick<Headers, "get">, authUrl = process.env.AUTH_URL): string {
  return siteOrigin({ host: headers.get("host"), proto: headers.get("x-forwarded-proto") }, authUrl);
}
