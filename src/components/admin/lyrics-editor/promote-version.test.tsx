import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import type { PromotionForm } from "@/lib/data/lyrics/promote";
import { promotionProblems, type PromoteSource } from "@/lib/lyrics/promote";
import { planOf, startChoices, type PromoteChoices } from "@/lib/lyrics/promote-flow";
import { PromoteVersion } from "./promote-version";

// HSA-471: step 2 of the promote flow, moved from the browser test. Invented work: version 100
// sings verses one to three. Variants "Clash a" and "Clash b" give verse 1 different words;
// "No verse 3" leaves verse 3 out; "Plain change" changes verse 2. The rules are tested in
// src/lib/lyrics; this tests what the step shows and when Next waits.

afterEach(cleanup);

const [V1, V2, V3] = [11, 12, 13];
const source: PromoteSource = {
  workId: 50,
  workRev: 2,
  versionId: 100,
  places: [V1, V2, V3].map((passageId, i) => ({ passageId, wording: `line one of verse ${i + 1}`, startsStanza: true })),
  variants: [
    { id: 1, name: "Clash a", passages: [{ passageId: V1, change: "CHANGED", wording: "line one of verse 1, as a" }] },
    { id: 2, name: "Clash b", passages: [{ passageId: V1, change: "CHANGED", wording: "line one of verse 1, as b" }] },
    { id: 3, name: "No verse 3", passages: [{ passageId: V3, change: "LEFT_OUT", wording: null }] },
    { id: 4, name: "Plain change", passages: [{ passageId: V2, change: "CHANGED", wording: "line one of verse 2, changed" }] },
  ],
  rows: [],
};
const form: PromotionForm = {
  source,
  version: { id: 100, name: "Book text" },
  standard: { id: 100, name: "Book text" },
  passageLabels: { [V1]: "verse 1", [V2]: "verse 2", [V3]: "verse 3" },
  variantNames: { "1": "Clash a", "2": "Clash b", "3": "No verse 3", "4": "Plain change" },
  rows: {},
  suggested: [],
};
const names = {
  passage: (id: number) => form.passageLabels[String(id)],
  variant: (id: number) => form.variantNames[String(id)],
  row: (id: number) => `row ${id}`,
};

function Step({ variantIds }: { variantIds: number[] }) {
  const [choices, setChoices] = useState<PromoteChoices>({ ...startChoices(variantIds, []), name: "Later words" });
  const plan = planOf(source, choices);
  const words = new Map(Object.entries(choices.words).map(([key, value]) => [Number(key), value]));
  const problems = promotionProblems(source, plan, { variantIds, version: { name: choices.name }, words, choices: new Map() }, names);
  return <PromoteVersion form={form} choices={choices} setChoices={(change) => setChoices(change)} plan={plan} names={names} locked={false} problems={problems} recordings={[]} onCancel={() => {}} onNext={() => {}} />;
}

describe("PromoteVersion", () => {
  it("fills the new version with each variant's words, marks the change, and lets a hand edit show as edited", () => {
    const { getByRole, getByText } = render(<Step variantIds={[4]} />);
    const place = getByRole("listitem", { name: "verse 2, part 2" });
    const words = within(place).getByRole("textbox", { name: "verse 2, part 2: words" }) as HTMLTextAreaElement;
    expect(words.value).toBe("line one of verse 2, changed");
    expect(within(place).getByText('changed by the variant "Plain change"')).toBeTruthy();
    expect((getByRole("checkbox", { name: "Make this the standard version" }) as HTMLInputElement).checked).toBe(false);
    fireEvent.change(words, { target: { value: "line one of verse 2, changed again" } });
    expect(getByText("edited")).toBeTruthy();
  });

  it("a clash needs one text: Next waits, an empty text does not count, and a left-out place is struck through", () => {
    const { getByRole } = render(<Step variantIds={[1, 2, 3]} />);
    const next = getByRole("button", { name: "Next: review the rows" }) as HTMLButtonElement;
    const place = getByRole("listitem", { name: "verse 1, part 1" });
    expect(within(place).getByText("The variants give verse 1 different words. Give one text for the new version.")).toBeTruthy();
    expect(next.disabled).toBe(true);

    fireEvent.click(within(place).getByRole("button", { name: 'Use the words of "Clash b"' }));
    const words = within(place).getByRole("textbox", { name: "verse 1, part 1: words" }) as HTMLTextAreaElement;
    expect(words.value).toBe("line one of verse 1, as b");
    expect(next.disabled).toBe(false);
    fireEvent.change(words, { target: { value: "" } });
    expect(next.disabled).toBe(true);
    fireEvent.change(words, { target: { value: "line one of verse 1, one text" } });
    expect(next.disabled).toBe(false);

    const out = getByRole("listitem", { name: "Left out: verse 3" });
    expect(out.querySelector("del")?.textContent).toBe("verse 3");
    expect(within(out).getByText('left out by the variant "No verse 3"')).toBeTruthy();
  });
});
