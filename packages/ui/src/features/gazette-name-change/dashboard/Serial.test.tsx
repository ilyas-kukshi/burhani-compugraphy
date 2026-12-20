import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient } from "@bc/api-client";
import { Dashboard } from "./Dashboard";

// Spec 0014.
function setup() {
  const user = userEvent.setup();
  render(<Dashboard api={new MockApiClient()} capabilities={{ desktop: false }} onAction={() => {}} onNewApplicant={() => {}} onSubmitToPortal={async () => {}} />);
  return user;
}
const tabs = () => within(screen.getByRole("tablist", { name: "Stage" }));

describe("Sr. No. and copyable numbers", () => {
  it("shows each applicant's Sr. No. and finds it by search", async () => {
    const user = setup();
    await screen.findByRole("tablist", { name: "Stage" });
    expect(screen.getByRole("columnheader", { name: "Sr. No." })).toBeInTheDocument();
    const serials = screen.getAllByRole("row").slice(1).map((r) => r.querySelector("td[data-label='Sr. No.']")?.textContent);
    expect(serials.every((s) => /^Gazz-\d+$/.test(s ?? ""))).toBe(true);
    const first = serials[0]!;
    await user.type(screen.getByRole("searchbox"), first.toLowerCase().replace("-", ""));
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((r) => r.querySelector("td[data-label='Sr. No.']")?.textContent)).toContain(first);
  });

  it("shows the application number without spaces and copies it on tap", async () => {
    const user = setup(); // user-event brings its own clipboard; spy on it afterwards
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: /^Submitted/ }));
    const copy = within(screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ })).getByRole("button", { name: /^Copy application number \d{22}$/ });
    expect(copy.textContent).toMatch(/^\d{22}$/);
    const before = window.location.hash;
    await user.click(copy);
    expect(writeText).toHaveBeenCalledWith(copy.textContent);
    expect(await screen.findByText("Copied")).toBeInTheDocument();
    expect(window.location.hash).toBe(before);
  });

  it("copies the registration number too", async () => {
    const user = setup(); // user-event brings its own clipboard; spy on it afterwards
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: /^Approved/ }));
    await user.click(screen.getByRole("button", { name: "Copy registration number M-26412091" }));
    expect(writeText).toHaveBeenCalledWith("M-26412091");
  });
});
