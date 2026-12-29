import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { Dashboard, type DashboardProps } from "./Dashboard";
import type { DashboardView } from "./view";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";

// Spec 0023. Published applicants with made-up names: [Sr. No., issue, pages made].
type Row = [serial: number, batch: string, made?: boolean];
const word = (n: number) => String.fromCharCode(65 + Math.floor(n / 26) % 26, 65 + (n % 26));

function setup(rows: Row[], props: Partial<DashboardProps> = {}, desktop = true) {
  const user = userEvent.setup();
  const backend = new MockBackend();
  const sample = backend.applicants.find((a) => a.id === "ap-g1")!;
  backend.applicants = [
    ...backend.applicants.filter((a) => a.stage === "submitted"),
    ...rows.map(([serial, batch, made]) => ({
      ...sample,
      id: `g${serial}`,
      serial,
      oldName: { first: `OLD ${word(serial)}`, last: "PATEL" },
      newName: { first: `NEW ${word(serial)}`, last: "PATEL" },
      applicationId: `26517416522396004${String(serial).padStart(5, "0")}`,
      dgps: { ...sample.dgps!, registrationNumber: `M-264${String(serial).padStart(5, "0")}` },
      gazette: { batch, seenAt: "2026-12-24T05:00:00.000Z" },
      ...(made ? { gazettePages: { at: "2026-12-25T05:00:00.000Z", by: { id: "p", name: "Ilyas" } } } : {}),
    })),
  ];
  const api = new MockApiClient({ backend });
  const portal = samplePortal("ready");
  const views: DashboardView[] = [];
  const element = (extra: Partial<DashboardProps> = {}) => (
    <Dashboard
      api={api}
      capabilities={{ desktop }}
      {...(desktop ? { portal, locations: testLocations } : {})}
      onAction={() => {}}
      onNewApplicant={() => {}}
      onSubmitToPortal={async () => {}}
      onViewChange={(v) => views.push(v)}
      {...props}
      {...extra}
    />
  );
  const utils = render(element());
  return { user, api, portal, views, element, ...utils };
}
type User = ReturnType<typeof userEvent.setup>;
const tab = (name: string | RegExp) => screen.findByRole("tab", { name });
const open = async (user: User, name: string | RegExp) => user.click(await tab(name));
const issue = (batch: string) => screen.getByRole("region", { name: `Gazette issue ${batch}` });
const issues = () => screen.queryAllByRole("region", { name: /^Gazette issue/ }).map((r) => within(r).getByRole("heading").textContent);
const serials = (el: HTMLElement) => within(el).queryAllByRole("row").slice(1).map((r) => r.querySelector("td[data-label='Sr. No.']")!.textContent);
const madeResult = (ids: string[]) => ({ folder: "/x", made: ids.length, madeIds: ids, files: ids.length + 1, problems: [] });
const fiveInA: Row[] = [[1, "3393"], [2, "3393"], [3, "3393"], [4, "3393"], [5, "3393"]];

describe("Published and History tabs", () => {
  it("moves applicants to History as their pages are made: the example in the spec", async () => {
    const { user, portal } = setup(fiveInA);
    await open(user, "Published (5)");
    expect(serials(issue("3393"))).toEqual(["Gazz-1", "Gazz-2", "Gazz-3", "Gazz-4", "Gazz-5"]);
    expect(issue("3393")).toHaveTextContent("5 applicants");
    await open(user, "History (0)");
    expect(screen.getByText("No gazette pages made yet.")).toBeInTheDocument();

    await open(user, "Published (5)");
    for (const n of [1, 2, 3]) await user.click(screen.getByRole("checkbox", { name: `Select OLD ${word(n)} PATEL for gazette pages` }));
    portal.gazetteResult = madeResult(["g1", "g2", "g3"]);
    await user.click(within(screen.getByRole("region", { name: "Selected for gazette pages" })).getByRole("button", { name: "Gazette pages (3)" }));
    await tab("Published (2)");
    expect(screen.getByText("They're in History now.")).toBeInTheDocument();
    expect(serials(issue("3393"))).toEqual(["Gazz-4", "Gazz-5"]);
    expect(issue("3393")).toHaveTextContent("2 of 5 left");
    await open(user, "History (3)");
    expect(serials(issue("3393"))).toEqual(["Gazz-1", "Gazz-2", "Gazz-3"]);
    expect(issue("3393")).toHaveTextContent("3 of 5 made");

    await open(user, "Published (2)");
    portal.gazetteResult = madeResult(["g4", "g5"]);
    await user.click(screen.getByRole("button", { name: "Gazette pages (2), Gazette issue 3393" }));
    await tab("Published (0)");
    expect(screen.getByText("All gazette pages are made.")).toBeInTheDocument();
    await open(user, "History (5)");
    expect(serials(issue("3393"))).toHaveLength(5);
  });

  it("keeps those with a problem in Published, and changes nothing when the folder is cancelled", async () => {
    const { user, portal, api } = setup(fiveInA);
    const mark = vi.spyOn(api, "markGazettePages");
    await open(user, "Published (5)");
    portal.gazetteResult = undefined;
    await user.click(screen.getByRole("button", { name: "Gazette pages (5), Gazette issue 3393" }));
    expect(mark).not.toHaveBeenCalled();
    portal.gazetteResult = { ...madeResult(["g1"]), problems: [{ name: "NEW AC PATEL", registrationNumber: "M-26400002", reason: "Not in this issue." }] };
    await user.click(screen.getByRole("button", { name: "Gazette pages (5), Gazette issue 3393" }));
    await tab("Published (4)");
    expect(mark).toHaveBeenCalledExactlyOnceWith(["g1"], true);
  });

  it("says so when the pages are saved but not recorded, and Mark as made fixes it after asking", async () => {
    const { user, portal, api } = setup(fiveInA);
    await open(user, "Published (5)");
    vi.spyOn(api, "markGazettePages").mockRejectedValueOnce(new Error("down"));
    portal.gazetteResult = madeResult(["g1", "g2"]);
    await user.click(screen.getByRole("button", { name: "Gazette pages (5), Gazette issue 3393" }));
    expect(await screen.findByText(/The pages are saved, but the list couldn't be updated/)).toBeInTheDocument();
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark as made" }));
    const dialog = within(screen.getByRole("dialog", { name: "Mark 2 applicants as made?" }));
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(await tab("Published (5)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark as made" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Mark as made" }));
    await tab("Published (3)");
    await tab("History (2)");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("History: makes pages again across issues, and moves back to Published", async () => {
    const { user, portal } = setup([[1, "3393", true], [2, "3392", true], [3, "3392", true]]);
    await open(user, "History (3)");
    await user.click(screen.getByRole("checkbox", { name: "Select everyone in Gazette issue 3393" }));
    await user.click(screen.getByRole("checkbox", { name: `Select OLD ${word(2)} PATEL for gazette pages` }));
    portal.gazetteResult = madeResult(["g1", "g2"]);
    await user.click(screen.getByRole("button", { name: "Make again (2)" }));
    await waitFor(() => expect(portal.calls.filter(([c]) => c === "gazettePages")).toHaveLength(1));
    expect((portal.calls.find(([c]) => c === "gazettePages")![1] as { id: string }[]).map((r) => r.id)).toEqual(["g1", "g2"]);
    await waitFor(() => expect(screen.queryByText("2 selected")).not.toBeInTheDocument());
    expect(await tab("History (3)")).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("checkbox", { name: "Select everyone in Gazette issue 3392" }));
    await user.click(screen.getByRole("button", { name: "Move to Published" }));
    await tab("Published (2)");
    expect(issues()).toEqual(["Gazette issue 3393"]);
  });

  it("drops ticks when the tab changes", async () => {
    const { user } = setup(fiveInA);
    await open(user, "Published (5)");
    await user.click(screen.getByRole("checkbox", { name: "Select everyone in Gazette issue 3393" }));
    expect(screen.getByText("5 selected")).toBeInTheDocument();
    await open(user, "History (0)");
    await open(user, "Published (5)");
    expect(screen.queryByText("5 selected")).not.toBeInTheDocument();
  });
});

const thirteen: Row[] = Array.from({ length: 13 }, (_, i): Row => [i + 1, String(3400 - i), true]);

describe("many issues", () => {
  it("History opens the newest two, shows 10, and Show more adds the rest; Published shows all", async () => {
    const { user } = setup([...thirteen, ...Array.from({ length: 12 }, (_, i): Row => [i + 30, String(3420 - i)])]);
    await open(user, "Published (12)");
    expect(issues()).toHaveLength(12);
    expect(screen.queryByRole("button", { name: /^Show more/ })).not.toBeInTheDocument();
    await open(user, "History (13)");
    expect(issues()).toHaveLength(10);
    expect(screen.getAllByRole("table")).toHaveLength(2);
    await user.click(within(issue("3398")).getByRole("button", { name: "Gazette issue 3398" }));
    expect(serials(issue("3398"))).toEqual(["Gazz-3"]);
    await user.click(within(issue("3400")).getByRole("button", { name: "Gazette issue 3400" }));
    expect(within(issue("3400")).queryByRole("table")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show more (3 older issues)" }));
    expect(issues()).toHaveLength(13);
    expect(screen.queryByRole("button", { name: /^Show more/ })).not.toBeInTheDocument();
  });

  it("search finds someone in an old, closed issue, and offers matches in other tabs", async () => {
    const { user } = setup([...thirteen, [40, "3401"]]);
    await open(user, "History (13)");
    await user.type(screen.getByRole("searchbox"), "Gazz-13");
    expect(serials(issue("3388"))).toEqual(["Gazz-13"]);
    expect(issues()).toHaveLength(1);
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "Gazz-40");
    await user.click(screen.getByRole("button", { name: "1 more in other stages. Show all" }));
    expect(screen.getByRole("table", { name: "Applicants" })).toHaveTextContent("Gazz-40");
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "Gazz-13");
    expect(within(screen.getByRole("table", { name: "Applicants" })).getAllByRole("row")[1]).toHaveTextContent("History");
  });

  it("keeps the tab, open sections and Show more on coming back", async () => {
    const { user, views, element, unmount } = setup(thirteen);
    await open(user, "History (13)");
    await user.click(within(issue("3398")).getByRole("button", { name: "Gazette issue 3398" }));
    await user.click(screen.getByRole("button", { name: /^Show more/ }));
    unmount();
    render(element({ initialView: views.at(-1) }));
    expect(await tab("History (13)")).toHaveAttribute("aria-selected", "true");
    expect(issues()).toHaveLength(13);
    expect(serials(issue("3398"))).toEqual(["Gazz-3"]);
  });
});

it("the website shows both tabs, without ticks or making pages", async () => {
  const { user } = setup([[1, "3393"], [2, "3393", true]], {}, false);
  for (const name of ["Published (1)", "History (1)"]) {
    await open(user, name);
    expect(issue("3393")).toHaveTextContent("1 of 2");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Gazette pages|Make again|Mark as made/ })).not.toBeInTheDocument();
  }
});
