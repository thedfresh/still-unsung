import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { addUser } from "@/lib/data/users";
import { getPrisma } from "@/lib/db";
import { resetDatabase } from "../support/reset-database";
import { showTypeId } from "../support/show-builder";

// HSA-472: a real HTTP 404 for a bad or unknown ID on an admin editor. It replaces the browser tests
// that asked for such addresses. The proxy sets the status before the page renders.

const db = getPrisma();
let adminToken: string;

beforeEach(async () => {
  await resetDatabase(db);
  const admin = await addUser({ email: "admin@example.test", role: "ADMIN" });
  adminToken = "invented-admin-session";
  await db.session.create({ data: { sessionToken: adminToken, userId: admin.id, expires: new Date(Date.now() + 3_600_000) } });
});
afterAll(async () => {
  await db.$disconnect();
});

const asAdmin = (path: string) => proxy(new NextRequest(`http://localhost${path}`, { headers: { cookie: `authjs.session-token=${adminToken}` } }));
const passes = (answer: Response) => answer.headers.get("x-middleware-next") === "1";

describe("the proxy on an admin editor's address", () => {
  it("answers 404 for a catalogue ID that does not exist, and passes a saved source", async () => {
    expect((await asAdmin("/admin/sources/999999999")).status).toBe(404);
    const { id } = await db.entity.create({ data: { kind: "SOURCE" } });
    await db.source.create({ data: { id, key: "invented-key", title: "Invented Source" } });
    expect(passes(await asAdmin(`/admin/sources/${id}`))).toBe(true);
  });

  it("answers 404 for every other kind, a bad ID, an unknown list and an unknown show", async () => {
    for (const path of ["/admin/works/999999999", "/admin/people/999999999", "/admin/bands/999999999", "/admin/places/999999999", "/admin/sources/not-a-number", "/admin/lists/no-such-list", "/admin/shows/999999999", "/admin/changes/pending/999999999"]) {
      expect((await asAdmin(path)).status, path).toBe(404);
    }
  });

  it("passes a saved show, a saved band and a list", async () => {
    const show = await db.entity.create({ data: { kind: "SHOW" } });
    await db.show.create({ data: { id: show.id, dateYear: 1977, showTypeId: await showTypeId() } });
    const band = await db.entity.create({ data: { kind: "BAND" } });
    await db.band.create({ data: { id: band.id, name: "Invented Proxy Band" } });
    for (const path of [`/admin/shows/${show.id}`, `/admin/bands/${band.id}`, "/admin/lists/set-types"]) {
      expect(passes(await asAdmin(path)), path).toBe(true);
    }
  });

  it("gives a signed-out visitor no 404, so the page can send them to sign in", async () => {
    const answer = await proxy(new NextRequest("http://localhost/admin/sources/999999999"));
    expect(passes(answer)).toBe(true);
  });
});
