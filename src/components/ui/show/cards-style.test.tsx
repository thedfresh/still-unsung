import { cleanup, render } from "@testing-library/react";
import { Activity } from "react";
import { afterEach, expect, it } from "vitest";
import { PageStyle } from "./cards-style";

afterEach(cleanup);

// Next.js keeps the page a reader left, hidden (`Activity`), for Back. Its style must not hide or
// mark the cards of the page the reader is on now (HSA-674).
it("a page's card style applies only while the page is on screen", () => {
  const page = (mode: "visible" | "hidden") => (
    <Activity mode={mode}>
      <PageStyle css='[data-show-card="1"]{display:none}' />
    </Activity>
  );
  const view = render(page("visible"));
  const media = () => document.querySelector("style")!.media;
  expect(document.querySelector("style")!.textContent).toContain('data-show-card="1"');
  expect(media()).toBe("");
  view.rerender(page("hidden"));
  expect(media()).toBe("not all");
  view.rerender(page("visible"));
  expect(media()).toBe("");
});
