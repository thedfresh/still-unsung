import { describe, expect, it } from "vitest";
import { dropWithJoins } from "./join-chain";

const item = (name: string, joinsNext: boolean) => ({ name, joinsNext });
const names = (items: { name: string }[]) => items.map((i) => i.name);

describe("dropWithJoins", () => {

  it("carries a segue across a dropped item that also runs on", () => {
    const out = dropWithJoins([item("a", true), item("x", true), item("b", false)], (i) => i.name !== "x");
    expect(names(out)).toEqual(["a", "b"]);
    expect(out[0].joinsNext).toBe(true);
  });
});
