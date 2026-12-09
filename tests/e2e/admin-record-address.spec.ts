import { expect, test } from "../support/e2e";

// HSA-324: one address per record. The editor is at `/admin/<kind>/<id>`; the old `/edit` address
// answers with one permanent redirect to it. One smoke test (HSA-472): it needs no browser page.

const KINDS = ["works", "people", "bands", "places", "sources", "shows"];

test("the old /edit address redirects permanently to the bare address, for every kind", async ({ request }) => {
  for (const kind of KINDS) {
    const response = await request.get(`/admin/${kind}/42/edit`, { maxRedirects: 0 });
    expect(response.status(), kind).toBe(308);
    expect(new URL(response.headers()["location"], "http://localhost").pathname, kind).toBe(`/admin/${kind}/42`);
  }
});
