// Stand-in for "next/server" in the plain public server. `connection()` tells Next.js not to
// prerender a page at build time; the plain server renders every page at request time anyway.
export async function connection(): Promise<void> {}
