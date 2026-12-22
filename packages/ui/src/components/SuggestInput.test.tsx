import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SuggestInput, type Suggestions } from "./SuggestInput";

const WORDS = ["RED", "RED APPLE", "RED BRICK", "GREEN"];
const suggestions: Suggestions = {
  suggest: (text) => WORDS.filter((w) => w.startsWith(text.trim()) && w !== text.trim()),
  isFinished: (text) => WORDS.includes(text.trim().toUpperCase()),
};

function Form({ onSubmit }: { onSubmit: () => void }) {
  const [value, setValue] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <button type="button">Before</button>
      <SuggestInput id="colour" aria-label="Colour" listLabel="Colours" suggestions={suggestions} value={value} onChange={(v) => setValue(v.toUpperCase())} onBlur={() => undefined} />
      <button type="submit">After</button>
    </form>
  );
}

async function setup() {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(<Form onSubmit={onSubmit} />);
  const box = screen.getByRole<HTMLInputElement>("combobox", { name: "Colour" });
  await user.click(box);
  return { user, box, onSubmit };
}
const highlighted = () => screen.queryByRole("option", { selected: true })?.textContent ?? null;

describe("SuggestInput", () => {
  it("opens when entered with nothing highlighted, so Tab passes through", async () => {
    const { user, box } = await setup();
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(highlighted()).toBeNull();
    await user.tab();
    expect(box).toHaveValue("");
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("highlights the best match while typing; Tab fills it, and the next Tab moves on", async () => {
    const { user, box } = await setup();
    await user.keyboard("g");
    expect(highlighted()).toBe("GREEN");
    expect(box).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { selected: true }).id);
    await user.tab();
    expect(box).toHaveValue("GREEN ");
    expect(box).toHaveFocus();
    expect(box.selectionStart).toBe(6);
    await user.tab();
    expect(box).toHaveValue("GREEN");
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("fills another with the arrows and Enter without submitting; Enter submits when nothing is highlighted", async () => {
    const { user, box, onSubmit } = await setup();
    await user.keyboard("r{ArrowDown}{Enter}");
    expect(box).toHaveValue("RED APPLE ");
    expect(onSubmit).not.toHaveBeenCalled();
    await user.keyboard("{Enter}");
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it("fills with a click and keeps the focus", async () => {
    const { user, box } = await setup();
    await user.click(screen.getByRole("option", { name: "RED BRICK" }));
    expect(box).toHaveValue("RED BRICK ");
    expect(box).toHaveFocus();
  });

  it("leaves the text as typed after Esc", async () => {
    const { user, box } = await setup();
    await user.keyboard("gr{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.tab();
    expect(box).toHaveValue("GR");
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("goes back with Shift+Tab, without filling", async () => {
    const { user, box } = await setup();
    await user.keyboard("gr");
    await user.tab({ shift: true });
    expect(box).toHaveValue("GR");
    expect(screen.getByRole("button", { name: "Before" })).toHaveFocus();
  });

  it("offers more after a finished text, but highlights nothing", async () => {
    const { user } = await setup();
    await user.keyboard("red");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["RED APPLE", "RED BRICK"]);
    expect(highlighted()).toBeNull();
  });

  it("keeps the cursor in place when correcting the middle, and highlights nothing", async () => {
    const { user, box } = await setup();
    await user.keyboard("rd{Escape}");
    box.setSelectionRange(1, 1);
    await user.keyboard("e");
    expect(box).toHaveValue("RED");
    expect(box.selectionStart).toBe(2);
    await user.clear(box);
    await user.keyboard("rd");
    box.setSelectionRange(0, 0);
    await user.keyboard("g");
    expect(highlighted()).toBeNull();
  });

  it("shows no list when nothing matches", async () => {
    const { user, box } = await setup();
    await user.keyboard("zzz");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(box).toHaveAttribute("aria-expanded", "false");
  });
});
