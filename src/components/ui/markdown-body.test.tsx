import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MarkdownBody } from "./markdown-body";

afterEach(cleanup);

const marks = <sup data-testid="marks">1</sup>;

describe("MarkdownBody trailing node", () => {
  it("sits inside the last paragraph, not after the block", () => {
    const { container, getByTestId } = render(<MarkdownBody source={"First paragraph.\n\nSecond paragraph."} trailing={marks} />);
    const paragraphs = [...container.querySelectorAll("p")];
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].querySelector("sup")).toBeNull();
    expect(getByTestId("marks").parentElement).toBe(paragraphs[1]);
    expect(paragraphs[1].textContent).toBe("Second paragraph.1");
  });

  it("follows the words of a single paragraph on the same line", () => {
    const { container, getByTestId } = render(<MarkdownBody source="He sings about leaving." trailing={marks} />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(getByTestId("marks").parentElement?.tagName).toBe("P");
    expect(container.querySelector("p")?.lastElementChild).toBe(getByTestId("marks"));
  });

  it("takes a paragraph of its own when the text ends with a list", () => {
    const { container, getByTestId } = render(<MarkdownBody source={"- one\n- two"} trailing={marks} />);
    expect(getByTestId("marks").parentElement?.tagName).toBe("P");
    expect(container.querySelector("li sup")).toBeNull();
  });

  it("adds nothing without a trailing node", () => {
    const { container } = render(<MarkdownBody source="Only words." />);
    expect(container.querySelectorAll("p")).toHaveLength(1);
    expect(container.querySelector("sup")).toBeNull();
  });
});

describe("MarkdownBody leading node", () => {
  it("sits at the start of the first paragraph, before its words", () => {
    const { container } = render(<MarkdownBody source={"First.\n\nSecond."} leading={<b>Name: </b>} trailing={marks} />);
    expect([...container.querySelectorAll("p")].map((p) => p.textContent)).toEqual(["Name: First.", "Second.1"]);
  });
});
