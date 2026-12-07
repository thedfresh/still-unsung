import { describe, expect, it } from "vitest";
import { SHOW_VIEWS, SHOW_VIEWS_HINT, renamedView, showViewHref, showViewOf, viewAddress } from "./show-views";

describe("the show page's views", () => {
  it("are Compact, Complete and Sources; any other ?view= value is the Compact view", () => {
    expect(SHOW_VIEWS.map((item) => item.label)).toEqual(["Compact", "Complete", "Sources"]);
    expect(showViewOf(undefined)).toBe("compact");
    expect(showViewOf("complete")).toBe("complete");
    expect(showViewOf("sources")).toBe("sources");
    expect(showViewOf("details")).toBe("compact");
    expect(showViewOf(["complete"])).toBe("compact");
    // The public hint leaves out the Sources view: only a signed-in curator sees it (HSA-419).
    expect(SHOW_VIEWS.filter((item) => item.curatorOnly).map((item) => item.view)).toEqual(["sources"]);
    expect(SHOW_VIEWS_HINT).toBe("Compact: the setlist · Complete: every row");
  });

  it("give the Compact view the plain address, and the others a ?view= address", () => {
    expect(showViewHref("1980-11-14-test", "compact")).toBe("/shows/1980-11-14-test");
    expect(showViewHref("1980-11-14-test", "complete")).toBe("/shows/1980-11-14-test?view=complete");
    expect(showViewHref("1980-11-14-test", "sources")).toBe("/shows/1980-11-14-test?view=sources");
  });

  it("send the old ?view=details to ?view=complete (the 301), and nothing else", () => {
    expect(renamedView("details")).toBe("complete");
    expect(viewAddress("/shows/1980-11-14-test", renamedView("details")!)).toBe("/shows/1980-11-14-test?view=complete");
    for (const value of [null, "", "complete", "sources", "compact"]) expect(renamedView(value)).toBeNull();
  });
});
