import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AdminRail } from "./admin-rail";

vi.mock("next/navigation", () => ({ usePathname: () => "/admin" }));

// HSA-438: the Changes badge counts what waits, and is hidden at 0.

afterEach(cleanup);

describe("AdminRail badge", () => {
  it("shows no badge when nothing waits", () => {
    const { queryByTestId } = render(<AdminRail changesCount={0} />);
    expect(queryByTestId("changes-badge")).toBeNull();
  });

  it("shows no badge when no count is given", () => {
    const { queryByTestId } = render(<AdminRail />);
    expect(queryByTestId("changes-badge")).toBeNull();
  });

  it("shows the count when something waits", () => {
    const { getByTestId } = render(<AdminRail changesCount={3} />);
    expect(getByTestId("changes-badge").textContent).toContain("3");
  });
});
