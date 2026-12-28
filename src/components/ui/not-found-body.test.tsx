import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NotFoundBody } from "./not-found-body";

describe("NotFoundBody", () => {
  it("has the plain sentence as its one heading, before the photo, the quote as text, and the photo's alt text and credit", () => {
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(<NotFoundBody quoteClass="typewriter" />);
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    expect(page.querySelector("h1")?.textContent).toBe("Error code 404: no page found at this address");
    expect(page.querySelector("h1 ~ figure")).not.toBeNull();
    expect(page.querySelector(".typewriter")?.textContent).toBe("If I knew the way, I would take you home");
    expect(page.querySelector("figure img")?.getAttribute("alt")).toMatch(/^A dirt road at dusk/);
    expect(page.querySelector("figcaption")?.textContent).toMatch(/^Photo: Arthur S\. Siegel.*Library of Congress\.$/);
    expect(page.querySelector("a")).toBeNull();
  });
});
