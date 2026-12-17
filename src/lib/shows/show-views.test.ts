import { describe, expect, it } from "vitest";
import { SHOW_VIEWS, SHOW_VIEWS_HINT, renamedView, showViewHref, showViewOf, viewAddress } from "./show-views";

describe("the show page's views", () => {
  it("are Complete, Verbose and Sources; any other ?view= value is the Complete view", () => {
    expect(SHOW_VIEWS.map((item) => item.label)).toEqual(["Complete", "Verbose", "Sources"]);
    expect(showViewOf(undefined)).toBe("complete");
    expect(showViewOf("verbose")).toBe("verbose");
    expect(showViewOf("sources")).toBe("sources");
    expect(showViewOf("compact")).toBe("complete");
    expect(showViewOf("details")).toBe("complete");
    expect(showViewOf(["verbose"])).toBe("complete");
    // The public hint leaves out the Sources view: only a signed-in curator sees it (HSA-419).
    expect(SHOW_VIEWS.filter((item) => item.curatorOnly).map((item) => item.view)).toEqual(["sources"]);
    expect(SHOW_VIEWS_HINT).toBe("Complete: the setlist and the show · Verbose: every row");
  });

  it("give the Complete view the plain address, and the others a ?view= address", () => {
    expect(showViewHref("1980-11-14-test", "complete")).toBe("/shows/1980-11-14-test");
    expect(showViewHref("1980-11-14-test", "verbose")).toBe("/shows/1980-11-14-test?view=verbose");
    expect(showViewHref("1980-11-14-test", "sources")).toBe("/shows/1980-11-14-test?view=sources");
  });

  it("send the old view names on (the 301): details to Verbose, compact and complete to the plain address", () => {
    const plain = "/shows/1980-11-14-test";
    expect(viewAddress(plain, renamedView("details")!)).toBe(`${plain}?view=verbose`);
    expect(viewAddress(plain, renamedView("compact")!)).toBe(plain);
    expect(viewAddress(plain, renamedView("complete")!)).toBe(plain);
    for (const value of [null, "", "verbose", "sources", "other"]) expect(renamedView(value)).toBeNull();
  });
});
