import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Readout } from "@/lib/changes/readout";
import { applyAdminPreview, previewAdminChanges, saveAdminChanges } from "@/lib/data/changes/admin-save";
import { listChangesets } from "@/lib/data/changes/list";
import { loadDraft, saveDraft } from "@/lib/data/drafts";
import { getPrisma } from "@/lib/db";
import type { CurrentUser } from "@/lib/roles";
import { seedActors } from "../support/actors";
import { resetDatabase } from "../support/reset-database";
import { addShow } from "../support/show-builder";

// HSA-310, architecture 3.8 and section 5: an editor's review step shows the server's preview,
// and Save applies exactly that preview. Invented data only.

const db = getPrisma();
let admin: CurrentUser;

beforeEach(async () => {
  await resetDatabase(db);
  ({ admin } = await seedActors());
});
afterAll(async () => {
  await db.$disconnect();
});

/** Every card as the admin reads it: its group, what happens, the record and each field. */
const cardsOf = (readout: Readout) =>
  readout.groups.flatMap((group) =>
    group.cards.map((card) => ({ group: group.heading, action: card.action, title: card.title, fields: card.fields.map(({ name, value, note }) => ({ name, value, note })) })),
  );

describe("the review step (HSA-310)", () => {
  it("shows the server preview, a new address included, and the apply writes exactly what it showed", async () => {
    const showId = await addShow({ slug: "1980-02-04", year: 1980, month: 2, day: 4, timeLabel: "Early" });
    const ref = { kind: "show" as const, key: String(showId) };
    await saveDraft(admin, ref, { v: 1, note: "an unsaved change" });
    const edits = [{ op: "update", type: "Show", id: showId, rev: 1, fields: { dateDay: 5, timeLabel: "Late" } }];

    const review = await previewAdminChanges({ edits, evidence: { ownKnowledge: true }, draft: ref }, async () => admin);
    if (review.status !== "preview") throw new Error(`no preview: ${JSON.stringify(review)}`);
    const address = cardsOf(review.readout).flatMap((card) => card.fields).find((field) => field.name === "address");
    expect(address?.value).toMatch(/1980-02-04 \(forwards to the new address\) → .*1980-02-05/);
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).dateDay).toBe(4);

    const saved = await applyAdminPreview({ token: review.token, draft: ref }, async () => admin);
    if (saved.status !== "saved") throw new Error(`not saved: ${JSON.stringify(saved)}`);
    const applied = (await listChangesets()).changes.find((change) => change.id === saved.changesetId);
    expect(applied?.counts).toBe(review.readout.counts);
    expect(cardsOf(applied?.readoutData as Readout)).toEqual(cardsOf(review.readout));
    expect(await loadDraft(admin, ref)).toBeNull();
  });
});

describe("the change log words a show's time (HSA-363)", () => {
  it("reads an added time as 20:00 and a lowered certainty on one marked line, each said once", async () => {
    const showId = await addShow({ slug: "1980-05-06", year: 1980, month: 5, day: 6 });
    const edits = [{ op: "update", type: "Show", id: showId, rev: 1, fields: { scheduledTime: "20:00", scheduledTimeCertainty: "PROBABLE" } }];
    const saved = await saveAdminChanges({ edits, evidence: { ownKnowledge: true } }, async () => admin);
    if (saved.status !== "saved") throw new Error(`not saved: ${JSON.stringify(saved)}`);

    const change = (await listChangesets()).changes.find((row) => row.id === saved.changesetId);
    expect(change?.counts).toBe("Changed 1 show.");
    expect(change?.readoutData.unusual).toEqual([]);
    const [group] = change?.readoutData.groups ?? [];
    expect(group.cards).toHaveLength(1);
    expect(group.cards[0].title).toBe("");
    const text = change?.readout ?? "";
    expect(text).toContain("\n  scheduled time: added 20:00\n");
    expect(text).toContain("\n  scheduled time certainty: confirmed → probable  (not confirmed)");
    expect(text).not.toContain("1970-01-01");
    expect(text.split("Changed 1 show.")).toHaveLength(2);
  });
});

describe("drafts and address changes keep unsaved work (HSA-323)", () => {
  it("keeps the remainder of a draft when only some changes saved, and clears it when all saved", async () => {
    const showId = await addShow({ slug: "1980-03-01", year: 1980, month: 3, day: 1 });
    const ref = { kind: "show" as const, key: String(showId) };
    await saveDraft(admin, ref, { v: 1, note: "two changes" });
    const remainder = { v: 1, note: "the unticked change stays" };
    const edits = [{ op: "update", type: "Show", id: showId, rev: 1, fields: { eventName: "Benefit" } }];

    const first = await previewAdminChanges({ edits, evidence: { ownKnowledge: true }, draft: ref }, async () => admin);
    if (first.status !== "preview") throw new Error(`no preview: ${JSON.stringify(first)}`);
    expect((await applyAdminPreview({ token: first.token, draft: ref, remainder }, async () => admin)).status).toBe("saved");
    expect(await loadDraft(admin, ref)).toEqual(remainder);

    const more = [{ op: "update", type: "Show", id: showId, rev: 2, fields: { eventName: "Benefit night" } }];
    expect((await saveAdminChanges({ edits: more, evidence: { ownKnowledge: true }, draft: ref }, async () => admin)).status).toBe("saved");
    expect(await loadDraft(admin, ref)).toBeNull();
  });

  it("returns the preview of a save that changes an address, and writes nothing until it is applied", async () => {
    const showId = await addShow({ slug: "1980-04-01", year: 1980, month: 4, day: 1 });
    const ref = { kind: "show" as const, key: String(showId) };
    await saveDraft(admin, ref, { v: 1, note: "a date change" });
    const edits = [{ op: "update", type: "Show", id: showId, rev: 1, fields: { dateDay: 2 } }];

    const result = await saveAdminChanges({ edits, evidence: { ownKnowledge: true }, draft: ref }, async () => admin);
    if (result.status !== "preview") throw new Error(`no preview: ${JSON.stringify(result)}`);
    expect(cardsOf(result.readout).flatMap((card) => card.fields).find((field) => field.name === "address")?.value).toContain("1980-04-02");
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).dateDay).toBe(1);
    expect(await loadDraft(admin, ref)).not.toBeNull();

    expect((await applyAdminPreview({ token: result.token, draft: ref }, async () => admin)).status).toBe("saved");
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).dateDay).toBe(2);
    expect(await loadDraft(admin, ref)).toBeNull();
  });
});
