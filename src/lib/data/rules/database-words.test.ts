import { describe, expect, it } from "vitest";
import { ORDER_KEYS } from "@/lib/data/order/order-keys";
import { databaseWords } from "./database-words";

describe("databaseWords: the order keys", () => {
  it("says a plain sentence for a violation of each of the three keys", () => {
    for (const key of ORDER_KEYS) {
      const words = databaseWords(new Error(`duplicate key value violates unique constraint "${key}"`));
      expect(words, key).toMatch(/same (position|sort key)/);
      expect(words, key).not.toContain("constraint");
    }
  });

  it("gives an undo its own words, with no preview to make", () => {
    for (const key of ORDER_KEYS) {
      const words = databaseWords(new Error(`duplicate key value violates unique constraint "${key}"`), { undo: true });
      expect(words, key).toContain("Undo that change first");
      expect(words, key).not.toContain("preview");
    }
  });
});
