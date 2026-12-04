import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Readout } from "@/lib/changes/readout";
import { applyAdminPreview, previewAdminChanges } from "@/lib/data/changes/admin-save";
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
    group.cards.map((card) => ({ group: group.heading, action: card.action, title: card.title, fields: card.fields.map(({ name, value, was, now }) => ({ name, value, was, now })) })),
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
    expect(address).toMatchObject({ was: expect.stringContaining("1980-02-04"), now: expect.stringContaining("1980-02-05") });
    expect((await db.show.findUniqueOrThrow({ where: { id: showId } })).dateDay).toBe(4);

    const saved = await applyAdminPreview({ token: review.token, draft: ref }, async () => admin);
    if (saved.status !== "saved") throw new Error(`not saved: ${JSON.stringify(saved)}`);
    const applied = (await listChangesets()).changes.find((change) => change.id === saved.changesetId);
    expect(applied?.counts).toBe(review.readout.counts);
    expect(cardsOf(applied?.readoutData as Readout)).toEqual(cardsOf(review.readout));
    expect(await loadDraft(admin, ref)).toBeNull();
  });
});
