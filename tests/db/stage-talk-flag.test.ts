// First: it mocks the Next-only imports with the plain server's stand-ins.
import { startPlainAlone, type PlainAlone } from "../support/plain-servers";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { seedLists } from "../../prisma/seed/index.ts";
import { formatPreview } from "@/lib/changes/preview-format";
import { saveAdminChanges } from "@/lib/data/changes/admin-save";
import { getPrisma } from "@/lib/db";
import { MORE_TALK_WORDS } from "@/lib/data/wording/show-page";
import { applyChanges, previewChanges, previewUndo } from "../support/agent-writes";
import { pageDocument } from "../support/page-html";
import { resetDatabase } from "../support/reset-database";
import { addUser } from "@/lib/data/users";
import { seedAdminSegment } from "../support/seed-basics";
import { addSet, addSegment, addShow, addSong, entity, freeDate, listValue, row, testSetType } from "../support/show-builder";

// HSA-644, data-model item 216: a talk segment's flag "show on the show page". The Complete view's
// Stage talk shows only flagged talk, a whole exchange when one part is flagged, and links to the
// Verbose view when it leaves talk out. The Verbose view and an interview show all talk.

const db = getPrisma();
const agentUser = async () => (await addUser({ email: "agent@example.test", role: "AGENT" })).id;

describe("the migration and new talk", () => {
  const migration = readFileSync("prisma/migrations/20261227160000_segment_on_show_page/migration.sql", "utf8");
  const flagStoredTalk = () => db.$executeRawUnsafe(migration.match(/^UPDATE .*$/m)![0]);

  beforeEach(async () => {
    await resetDatabase(db);
    await seedLists(db);
  });

  it("adds the column with no default flag, then flags every spoken segment, a spoken work that is not counted included", async () => {
    expect(migration).not.toMatch(/DROP|RENAME|ALTER COLUMN/i);
    const { setId, segmentId: talkId } = await seedAdminSegment(db);
    const interviewKind = await listValue("work_kinds", "name", "invented interview", { tickedByDefault: false });
    const interview = await entity("WORK");
    await row("works", ["id", "title", "workKindId"], [interview, "An Invented Interview", interviewKind]);
    const spokenWork = await addSegment(setId, "b", { workId: interview, delivery: "SPOKEN" });
    const sung = await addSegment(setId, "c", { workId: await addSong("Invented Song"), delivery: "SUNG" });
    // As before the migration: nothing is flagged.
    await db.segment.updateMany({ data: { onShowPage: false } });
    const revs = await db.segment.findMany({ select: { id: true, rev: true }, orderBy: { id: "asc" } });

    expect(await flagStoredTalk()).toBe(2);
    const flags = Object.fromEntries((await db.segment.findMany({ select: { id: true, onShowPage: true } })).map((r) => [r.id, r.onShowPage]));
    expect(flags).toEqual({ [talkId]: true, [spokenWork]: true, [sung]: false });
    expect(await db.segment.findMany({ select: { id: true, rev: true }, orderBy: { id: "asc" } })).toEqual(revs);
  });

  it("stores new talk not flagged, from the admin save and from the agent", async () => {
    const { admin, setId, segmentId, sourceId } = await seedAdminSegment(db);
    const saved = await saveAdminChanges({ edits: [{ op: "create", type: "Segment", after: segmentId, fields: { setId, delivery: "SPOKEN", summary: "Admin talk." } }], evidence: { ownKnowledge: true } }, async () => admin);
    expect(saved.status).toBe("saved");
    const agentId = await agentUser();
    const preview = await previewChanges(agentId, { evidence: { sourceId, place: "page 1" }, edits: [{ op: "create", type: "Segment", after: segmentId, fields: { setId, delivery: "SPOKEN", summary: "Agent talk." } }] });
    expect(formatPreview(preview)).toContain("show in stage talk on the show page: no");
    await applyChanges(agentId, preview.token as string);
    const added = await db.segment.findMany({ where: { summary: { in: ["Admin talk.", "Agent talk."] } }, select: { onShowPage: true } });
    expect(added).toEqual([{ onShowPage: false }, { onShowPage: false }]);
  });

  it("previews, applies and undoes the flag through the agent's save, in plain words", async () => {
    const { segmentId, sourceId } = await seedAdminSegment(db);
    await db.segment.update({ where: { id: segmentId }, data: { onShowPage: true } });
    const agentId = await agentUser();
    const before = await db.segment.findUniqueOrThrow({ where: { id: segmentId } });
    const preview = await previewChanges(agentId, { evidence: { sourceId, place: "page 2" }, edits: [{ op: "update", type: "Segment", id: segmentId, rev: before.rev, fields: { onShowPage: false } }] });
    const text = formatPreview(preview);
    expect(text).toContain("show in stage talk on the show page: yes → no");
    expect(text).not.toContain("onShowPage");
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).onShowPage).toBe(true);
    const applied = await applyChanges(agentId, preview.token as string);
    if (!applied.ok) throw new Error("the apply met a conflict");
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).onShowPage).toBe(false);
    const undo = await previewUndo(agentId, applied.changesetId);
    expect(formatPreview(undo)).toContain("show in stage talk on the show page: no → yes");
    await applyChanges(agentId, undo.token as string);
    expect((await db.segment.findUniqueOrThrow({ where: { id: segmentId } })).onShowPage).toBe(true);
  });
});

describe("the show page", () => {
  const tag = randomBytes(4).toString("hex");
  const said = (word: string) => `Talk ${word} ${tag}.`;
  let server: PlainAlone;
  const slugs = { mixed: `talk-mixed-${tag}`, none: `talk-none-${tag}`, interview: `talk-interview-${tag}` };

  /** A talk segment with its summary. */
  async function talkAt(setId: number, key: string, word: string, onShowPage: boolean): Promise<void> {
    const id = await addSegment(setId, key, { workId: null, delivery: "SPOKEN", onShowPage });
    await db.segment.update({ where: { id }, data: { summary: said(word) } });
  }

  /** A show with one set; `build` adds its segments. */
  async function showWith(slug: string, build: (setId: number) => Promise<void>): Promise<number> {
    const showId = await addShow({ slug, ...(await freeDate()) });
    await build(await addSet(showId, await testSetType(tag)));
    return showId;
  }

  beforeAll(async () => {
    await resetDatabase(db);
    const [alpha, beta, gamma, tease] = await Promise.all(["Alpha", "Beta", "Gamma", "Tease"].map((title) => addSong(`${title} ${tag}`)));
    // Alpha, then an exchange (x, a fragment, y) with only y flagged, then Beta, z (not flagged), Gamma.
    await showWith(slugs.mixed, async (setId) => {
      await addSegment(setId, "a", { workId: alpha });
      await talkAt(setId, "b", "x", false);
      await addSegment(setId, "c", { workId: tease, extent: "FRAGMENT" });
      await talkAt(setId, "d", "y", true);
      await addSegment(setId, "e", { workId: beta });
      await talkAt(setId, "f", "z", false);
      await addSegment(setId, "g", { workId: gamma });
    });
    await showWith(slugs.none, async (setId) => {
      await addSegment(setId, "a", { workId: alpha });
      await talkAt(setId, "b", "w", false);
    });
    const interview = await showWith(slugs.interview, async (setId) => {
      await talkAt(setId, "a", "v", false);
      await addSegment(setId, "b", { workId: alpha });
    });
    await db.show.update({ where: { id: interview }, data: { showTypeId: await listValue("show_types", "name", "Interview") } });
    server = await startPlainAlone();
  }, 120_000);

  afterAll(async () => {
    await server?.stop();
  });

  const stageTalk = async (slug: string, query = "") => pageDocument(await server.html(`/shows/${slug}${query}`)).querySelector('section[aria-labelledby="stage-talk"]');
  const moreLink = (section: Element | null) => section?.querySelector("[data-more-talk] a") ?? null;

  it("the Complete view shows flagged talk only, and an exchange with one flagged part whole, with its fragment", async () => {
    const section = await stageTalk(slugs.mixed);
    const items = [...(section?.querySelectorAll("li") ?? [])];
    expect(items).toHaveLength(1);
    const text = items[0].textContent ?? "";
    expect(text).toContain(said("x"));
    expect(text).toContain(`Tease ${tag}`);
    expect(text).toContain(said("y"));
    expect(section?.textContent).not.toContain(said("z"));
  });

  it("links to the Verbose view of the same show when it leaves talk out, also when no talk is flagged", async () => {
    for (const slug of [slugs.mixed, slugs.none]) {
      const link = moreLink(await stageTalk(slug));
      expect(link?.getAttribute("href")).toBe(`/shows/${slug}?view=verbose`);
      expect(link?.textContent).toBe(MORE_TALK_WORDS.link);
    }
    const none = await stageTalk(slugs.none);
    expect(none?.querySelectorAll("li")).toHaveLength(0);
    expect(none?.textContent).not.toContain(said("w"));
  });

  it("on an interview, shows talk that is not flagged, with no link line", async () => {
    const section = await stageTalk(slugs.interview);
    expect(section?.textContent).toContain(said("v"));
    expect(moreLink(section)).toBeNull();
  });

  it("the Verbose view shows all talk, flagged or not", async () => {
    const page = await server.html(`/shows/${slugs.mixed}?view=verbose`);
    for (const word of ["x", "y", "z"]) expect(page).toContain(said(word));
    expect(await server.html(`/shows/${slugs.none}?view=verbose`)).toContain(said("w"));
  });
});
