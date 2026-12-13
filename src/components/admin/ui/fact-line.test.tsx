import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FactLine, HowSure } from "@/components/admin/ui/fact-line";

// HSA-501: the fact line and its how-sure word. Every level of the schema's Certainty is offered,
// worded from `src/lib/certainty.ts` ("Not known"). Invented data only.

afterEach(cleanup);

const word = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("the how-sure word", () => {
  it("reads Confirmed as quiet grey text and a doubt as an amber tag", () => {
    const { rerender } = render(<HowSure fact="the date" value="CONFIRMED" onChange={() => {}} />);
    expect(word("Confirmed, how sure: the date").className).toContain("text-muted");
    rerender(<HowSure fact="the date" value="PROBABLE" onChange={() => {}} />);
    expect(word("Probable, how sure: the date").className).toContain("bg-doubt-tint");
    rerender(<HowSure fact="the date" value="UNKNOWN" onChange={() => {}} />);
    expect(word("Not known, how sure: the date").textContent).toBe("Not known");
  });

  it("opens the four levels as a menu, on the current one", () => {
    render(<HowSure fact="the date" value="POSSIBLE" onChange={() => {}} />);
    fireEvent.click(word("Possible, how sure: the date"));
    const items = screen.getAllByRole("menuitemradio");
    expect(items.map((item) => item.textContent)).toEqual(["Confirmed", "Probable", "Possible", "Not known"]);
    expect(items[2].getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(items[2]);
  });

  it("moves with the arrow keys, picks with Enter and gives the choice back", () => {
    const onChange = vi.fn();
    render(<HowSure fact="the date" value="CONFIRMED" onChange={onChange} />);
    const button = word("Confirmed, how sure: the date");
    button.focus();
    fireEvent.keyDown(button, { key: "ArrowDown" });
    const menu = screen.getByRole("menu", { name: "How sure: the date" });
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement?.textContent).toBe("Probable");
    fireEvent.keyDown(menu, { key: "End" });
    expect(document.activeElement?.textContent).toBe("Not known");
    fireEvent.click(document.activeElement as HTMLElement);
    expect(onChange).toHaveBeenCalledWith("UNKNOWN");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("closes on Escape and returns to the word without a change", () => {
    const onChange = vi.fn();
    render(<HowSure fact="the date" value="CONFIRMED" onChange={onChange} />);
    const button = word("Confirmed, how sure: the date");
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(button);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("offers only the levels a page passes in, and the stored level too", () => {
    render(<HowSure fact="the date" value="UNKNOWN" options={[["PROBABLE", "Probable"]]} onChange={() => {}} />);
    fireEvent.click(word("Not known, how sure: the date"));
    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual(["Probable", "Not known"]);
  });

  it("changes the word after a pick", () => {
    function Harness() {
      const [value, setValue] = useState("CONFIRMED");
      return <HowSure fact="the date" value={value} onChange={setValue} />;
    }
    render(<Harness />);
    fireEvent.click(word("Confirmed, how sure: the date"));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Probable" }));
    expect(word("Probable, how sure: the date")).toBeTruthy();
  });
});

describe("the fact line", () => {
  it("puts the label left of the value, then how sure and the cite mark", () => {
    render(<FactLine label="Date" value={<span>1980-02-04</span>} sure={<span>SURE</span>} cite={<span>CITE</span>} />);
    expect(screen.getByText("Date")).toBeTruthy();
    const text = screen.getByText("1980-02-04").parentElement!.textContent;
    expect(text).toBe("1980-02-04SURECITE");
  });
});
