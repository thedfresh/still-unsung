import { describe, expect, it } from "vitest";
import { LEAD_LENGTH, noteLead } from "./lead";

describe("noteLead", () => {
  it("takes the first line with words, as plain text", () => {
    expect(noteLead("\n\n## Heard on a tape\nSecond line.")).toBe("Heard on a tape");
    expect(noteLead("A **bold** word, a [link](/x) and `code`.")).toBe("A bold word, a link and code.");
  });

  it("gives a wikilink the author's words, never a record's name", () => {
    expect(noteLead("Played [[song:test-song|the test song]] and [[band:Test Band]] on [[1980-01-02]].")).toBe(
      "Played the test song and Test Band on 1980-01-02.",
    );
  });

  it("cuts a long line at a space and ends it with an ellipsis", () => {
    const long = `${"word ".repeat(60)}end`;
    const lead = noteLead(long) ?? "";
    expect(lead.endsWith("word…")).toBe(true);
    expect(lead.length).toBeLessThanOrEqual(LEAD_LENGTH + 1);
  });

  it("keeps underscores inside words and skips lines with no letter or digit", () => {
    expect(noteLead("---\n| --- | --- |\nSee snake_case_name and _this_ one.")).toBe("See snake_case_name and this one.");
  });

  it("gives null for a note with no words", () => {
    expect(noteLead("  \n \n")).toBeNull();
  });
});
