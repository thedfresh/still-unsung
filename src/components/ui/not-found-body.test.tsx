import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotFoundBody } from "./not-found-body";

describe("NotFoundBody", () => {
  it("has one heading that reads as Page not found, the quote as text, the photo's alt text and credit, and one sentence", () => {
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(<NotFoundBody quoteClass="typewriter" />);
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1 img")?.getAttribute("alt")).toBe("Page not found");
    expect(page.querySelector(".typewriter")?.textContent).toBe("If I knew the way, I would take you home");
    expect(page.querySelector("figure img")?.getAttribute("alt")).toMatch(/^A dirt road at dusk/);
    expect(page.querySelector("figcaption")?.textContent).toMatch(/^Photo: Arthur S\. Siegel.*Library of Congress\.$/);
    expect(page.textContent).toContain("There is no page at this address.");
    expect(page.querySelector("a")).toBeNull();
  });
});
