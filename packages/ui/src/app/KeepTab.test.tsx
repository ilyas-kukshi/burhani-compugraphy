import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { fullName } from "@bc/core";
import { SessionProvider } from "../access/SessionProvider";
import { testLocations } from "../features/gazette-name-change/applicant/testing";
import { AppPages } from "./AppPages";

// Spec 0022: the list remembers where you were.
function setup() {
  const user = userEvent.setup();
  const api = new MockApiClient({ backend: new MockBackend() });
  render(
    <SessionProvider api={api} signInButton={(onCredential) => <button onClick={() => onCredential("owner@example.com|Ilyas")}>Sign in</button>}>
      <AppPages api={api} locations={testLocations} loadTemplate={async () => new Uint8Array()} />
    </SessionProvider>,
  );
  return { user, api };
}

const setScroll = (y: number) => Object.defineProperty(window, "scrollY", { value: y, configurable: true });
let scrollTo: ReturnType<typeof vi.fn>;
beforeEach(() => {
  scrollTo = vi.fn();
  vi.stubGlobal("scrollTo", scrollTo);
  setScroll(0);
});
afterEach(() => {
  vi.unstubAllGlobals();
  setScroll(0);
  window.location.hash = "";
});

const tab = (name: RegExp) => screen.findByRole("tab", { name });
const expectTab = async (name: RegExp) => expect(await tab(name)).toHaveAttribute("aria-selected", "true");
const rows = () => within(screen.getByRole("table", { name: "Applicants" })).getAllByRole("row").slice(1);
const openFirst = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(within(rows()[0]!).getAllByRole("link")[0]!);
  await waitFor(() => expect(screen.queryByRole("tablist", { name: "Stage" })).not.toBeInTheDocument());
};
const back = () => {
  window.location.hash = "#/";
};

describe("coming back to the list", () => {
  it("opens on Needs fix first, then keeps the tab an application was opened from", async () => {
    const { user } = setup();
    await expectTab(/^Needs fix/);
    await user.click(await tab(/^Submitted/));
    await openFirst(user);
    await user.click(await screen.findByRole("button", { name: /Dashboard/ }));
    await expectTab(/^Submitted/);
  });

  it("keeps it after People and Settings", async () => {
    const { user } = setup();
    await user.click(await tab(/^Paid/));
    for (const page of ["#/settings", "#/people"]) {
      window.location.hash = page;
      await waitFor(() => expect(screen.queryByRole("tablist", { name: "Stage" })).not.toBeInTheDocument());
      back();
      await expectTab(/^Paid/);
    }
  });

  it("keeps the search, its scope, the batch, the source and the scroll position", async () => {
    const { user } = setup();
    await tab(/^Needs fix/);
    await user.click(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" }));
    await user.click(screen.getByRole("button", { name: "All stages" }));
    await user.type(screen.getByRole("searchbox"), "a");
    const source = screen.getByRole("combobox", { name: "Source" });
    await user.selectOptions(source, "generated_form");
    const shown = rows().length;
    setScroll(420);
    fireEvent.scroll(window);
    await openFirst(user);
    setScroll(0);
    fireEvent.scroll(window);
    scrollTo.mockClear();
    back();
    await expectTab(/^Paid/);
    expect(screen.getByRole("searchbox")).toHaveValue("a");
    expect(screen.getByRole("button", { name: "All stages" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Batch 4 Dec, 7 applicants" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("combobox", { name: "Source" })).toHaveValue("generated_form");
    expect(rows()).toHaveLength(shown);
    expect(scrollTo).toHaveBeenLastCalledWith(0, 420);
  });

  it("starts afresh after signing out", async () => {
    const { user } = setup();
    await user.click(await tab(/^Paid/));
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    await user.click(await screen.findByRole("button", { name: "Sign in" }));
    await expectTab(/^Needs fix/);
  });
});

describe("after Save", () => {
  it("stays on the tab and names no tab when the applicant didn't move", async () => {
    const { user } = setup();
    await user.click(await tab(/^Preparing/));
    await openFirst(user);
    await user.click(await screen.findByRole("button", { name: "Save" }));
    await expectTab(/^Preparing/);
    expect(screen.getByText(/^Saved /)).not.toHaveTextContent("Now in");
  });

  it("stays on the tab, says where a moved applicant went, and drops the message after another page", async () => {
    const { user, api } = setup();
    await user.click(await tab(/^Preparing/));
    const list = await api.listApplicants();
    const name = rows()[0]!.textContent!;
    const id = list.find((a) => a.stage === "preparing" && name.includes(fullName(a.oldName)))!.id;
    const real = api.listApplicants.bind(api);
    await openFirst(user);
    // The server moved it on saving.
    vi.spyOn(api, "listApplicants").mockImplementation(async (o) => (await real(o)).map((a) => (a.id === id ? { ...a, stage: "ready_to_submit" as const } : a)));
    await user.click(await screen.findByRole("button", { name: "Save" }));
    await expectTab(/^Preparing/);
    expect(screen.getByText(/^Saved /)).toHaveTextContent(/Now in Ready to submit\.$/);
    window.location.hash = "#/settings";
    await waitFor(() => expect(screen.queryByRole("tablist", { name: "Stage" })).not.toBeInTheDocument());
    back();
    await expectTab(/^Preparing/);
    expect(screen.queryByText(/^Saved /)).not.toBeInTheDocument();
  });

  it("opens a new applicant's tab with search and filters cleared", async () => {
    const { user } = setup();
    await user.click(await tab(/^Submitted/));
    await user.type(screen.getByRole("searchbox"), "verma");
    await user.click(screen.getByRole("button", { name: "All stages" }));
    await user.click(screen.getByRole("button", { name: "New applicant" }));
    const type = async (label: string, value: string) => user.type(await screen.findByLabelText(label), value);
    await type("Old name: Name", "anita");
    await type("New name: Name", "anita");
    await type("New name: Surname", "patil");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await expectTab(/^Preparing/);
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Preparing only" })).toHaveAttribute("aria-pressed", "true");
    expect(rows().some((r) => r.textContent!.includes("ANITA PATIL"))).toBe(true);
    expect(screen.getByText(/^Saved ANITA PATIL/)).not.toHaveTextContent("Now in");
  });

  it("keeps a tab that became empty", async () => {
    const { user, api } = setup();
    await user.click(await tab(/^Needs fix/));
    await openFirst(user);
    const real = api.listApplicants.bind(api);
    vi.spyOn(api, "listApplicants").mockImplementation(async (o) => (await real(o)).filter((a) => a.stage !== "needs_fix"));
    back();
    await expectTab(/^Needs fix \(0\)/);
    expect(screen.getByText("Nothing in Needs fix.")).toBeInTheDocument();
  });
});
