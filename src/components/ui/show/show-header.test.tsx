import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { show } from "@/lib/shows/test-objects";
import { ShowHeader } from "./show-header";

afterEach(cleanup);

// The eyebrow names the show type only when it is not the usual one (item 133). The import stored
// the usual type as "Public Performance", so the check ignores case.
describe("ShowHeader eyebrow", () => {
  const draw = (showType: string) =>
    render(<ShowHeader show={show({ showType })} prev={null} next={null} view="compact" />).container.textContent ?? "";

  it("shows no type for a show stored with the ordinary type, in either case", () => {
    expect(draw("Public performance")).not.toMatch(/public performance/i);
    expect(draw("Public Performance")).not.toMatch(/public performance/i);
  });

  it("shows the type of any other show", () => {
    expect(draw("Radio session")).toContain("Radio session");
  });
});
