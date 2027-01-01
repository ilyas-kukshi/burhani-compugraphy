import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { Dashboard } from "./Dashboard";
import { approvalSummary } from "./dgpsText";
import { samplePortal } from "../portal/testing";
import { testLocations } from "../applicant/testing";

// Spec 0027. Approved applicants with made-up names: [Sr. No., approval seen, printed].
type Row = [serial: number, seen: string, printed?: boolean];
const JAN1 = "2027-01-01T05:00:00.000Z";
const DEC30 = "2026-12-30T05:00:00.000Z";
const word = (n: number) => String.fromCharCode(65 + n);

function setup(rows: Row[], desktop = true, published = false) {
  const user = userEvent.setup();
  const backend = new MockBackend();
  const sample = backend.applicants.find((a) => a.id === "ap-g1")!;
  const { gazette, ...approved } = sample;
  backend.applicants = [
    ...backend.applicants.filter((a) => a.stage === "submitted"),
    ...rows.map(([serial, seen, printed]) => ({
      ...approved,
      ...(published ? { gazette: gazette! } : {}),
      stage: published ? ("published" as const) : ("approved" as const),
      id: `a${serial}`,
      serial,
      oldName: { first: `OLD ${word(serial)}`, last: "PATEL" },
      newName: { first: `NEW ${word(serial)}`, last: "PATEL" },
      applicationId: `26519900000000009000${String(serial).padStart(2, "0")}`,
      dgps: { ...sample.dgps!, registrationNumber: `M-265000${String(serial).padStart(2, "0")}`, decidedAt: seen },
      ...(printed ? { approvalPage: { at: seen, by: { id: "p", name: "Ilyas" } } } : {}),
    })),
  ];
  const api = new MockApiClient({ backend });
  const portal = samplePortal("ready");
  render(
    <Dashboard api={api} capabilities={{ desktop }} {...(desktop ? { portal, locations: testLocations } : {})} onAction={() => {}} onNewApplicant={() => {}} onSubmitToPortal={async () => {}} />,
  );
  return { user, api, portal };
}
const open = async (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(await screen.findByRole("tab", { name }));
const day = (name: RegExp) => screen.getByRole("region", { name });
const serials = (el: HTMLElement) => within(el).queryAllByRole("row").slice(1).map((r) => r.querySelector("td[data-label='Sr. No.']")!.textContent);
const result = (ids: string[], over = {}) => ({ folder: "/x", made: ids.length, madeIds: ids, files: ids.length + (ids.length > 1 ? 1 : 0), problems: [], noCopy: 0, ...over });
const asked = (portal: ReturnType<typeof samplePortal>) => portal.calls.filter(([c]) => c === "approvalPages").map(([, r]) => (r as { id: string }[]).map((x) => x.id));
const rows: Row[] = [[3, JAN1, true], [2, JAN1], [1, JAN1], [4, DEC30, true], [5, DEC30, true]];

describe("the Approved tab by date", () => {
  it("groups by day, newest first; the button takes only those not printed, then prints all again", async () => {
    const { user, portal } = setup(rows);
    await open(user, "Approved (5)");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual([expect.stringMatching(/^Approval seen 1 Jan/), expect.stringMatching(/^Approval seen 30 Dec/)]);
    expect(serials(day(/seen 1 Jan/))).toEqual(["Gazz-1", "Gazz-2", "Gazz-3"]);
    expect(day(/seen 1 Jan/)).toHaveTextContent("3 applicants · 2 left");
    expect(within(day(/seen 1 Jan/)).getAllByText("Not printed")).toHaveLength(2);
    expect(day(/seen 30 Dec/)).toHaveTextContent("2 applicants · all printed");
    expect(within(day(/seen 30 Dec/)).queryByRole("table")).not.toBeInTheDocument();

    portal.approvalResult = result(["a1", "a2"]);
    await user.click(screen.getByRole("button", { name: /^Approval pages \(2\), Approval seen 1 Jan/ }));
    expect(await screen.findByText("Made approval pages for 2 applicants: 2 files and 1 combined file.")).toBeInTheDocument();
    await waitFor(() => expect(day(/seen 1 Jan/)).toHaveTextContent("3 applicants · all printed"));
    expect(screen.getByRole("tab", { name: "Approved (5)" })).toBeInTheDocument();
    portal.approvalResult = result(["a1", "a2", "a3"]);
    await user.click(screen.getByRole("button", { name: /^Print again \(3\), Approval seen 1 Jan/ }));
    expect(asked(portal)).toEqual([["a1", "a2"], ["a1", "a2", "a3"]]);
    await user.click(await screen.findByRole("button", { name: "Show files" }));
    expect(portal.calls).toContainEqual(["gazetteShow", "/x"]);
  });

  it("ticks across days; those with a problem stay not printed; cancelling changes nothing", async () => {
    const { user, portal, api } = setup(rows);
    const mark = vi.spyOn(api, "markApprovalPages");
    await open(user, "Approved (5)");
    await user.click(screen.getByRole("checkbox", { name: "Select OLD B PATEL for approval pages" }));
    await user.click(screen.getByRole("checkbox", { name: /^Select everyone in Approval seen 30 Dec/ }));
    const bar = () => within(screen.getByRole("region", { name: "Selected for approval pages" }));
    portal.approvalResult = undefined;
    await user.click(bar().getByRole("button", { name: "Approval pages (3)" }));
    expect(mark).not.toHaveBeenCalled();
    portal.approvalResult = result(["a4", "a5"], { problems: [{ name: "NEW B PATEL", registrationNumber: "M-26500001", reason: "DGPS didn't answer." }], noCopy: 2 });
    await user.click(bar().getByRole("button", { name: "Approval pages (3)" }));
    expect(await screen.findByText(/2 have no folder on this computer/)).toBeInTheDocument();
    expect(screen.getByText("NEW B PATEL: DGPS didn't answer.")).toBeInTheDocument();
    expect(mark).toHaveBeenCalledExactlyOnceWith(["a4", "a5"], true);
    expect(day(/seen 1 Jan/)).toHaveTextContent("2 left");
  });

  it("saved but not recorded: says so, and Mark as printed fixes it; Mark as not printed undoes it", async () => {
    const { user, portal, api } = setup(rows);
    await open(user, "Approved (5)");
    vi.spyOn(api, "markApprovalPages").mockRejectedValueOnce(new Error("down"));
    portal.approvalResult = result(["a1", "a2"]);
    await user.click(screen.getByRole("button", { name: /^Approval pages \(2\), Approval seen 1 Jan/ }));
    expect(await screen.findByText(/The pages are saved, but the list couldn't be updated/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark as printed" }));
    expect(await screen.findByText("2 applicants are marked as printed.")).toBeInTheDocument();
    await waitFor(() => expect(day(/seen 1 Jan/)).toHaveTextContent("all printed"));
    await user.click(screen.getByRole("checkbox", { name: /^Select everyone in Approval seen 30 Dec/ }));
    expect(screen.queryByRole("button", { name: "Mark as printed" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Mark as not printed" }));
    await waitFor(() => expect(day(/seen 30 Dec/)).toHaveTextContent("2 left"));
  });

  it("search opens a closed day and limits the button to the match", async () => {
    const { user, portal } = setup(rows);
    await open(user, "Approved (5)");
    await user.type(screen.getByRole("searchbox"), "Gazz-5");
    expect(serials(day(/seen 30 Dec/))).toEqual(["Gazz-5"]);
    await user.click(screen.getByRole("button", { name: /^Print again \(1\)/ }));
    expect(asked(portal)).toEqual([["a5"]]);
  });

  it("the website shows the days without ticks or printing", async () => {
    const { user } = setup(rows, false);
    await open(user, "Approved (5)");
    expect(day(/seen 1 Jan/)).toHaveTextContent("3 applicants · 2 left");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approval pages|Print again|Mark as/ })).not.toBeInTheDocument();
  });

  it("a published applicant's approval page can be made from its row, and it stays in Published", async () => {
    const { user, portal } = setup([[1, JAN1], [2, JAN1]], true, true);
    await open(user, "Published (2)");
    portal.approvalResult = result(["a1"]);
    await user.click(within(screen.getByRole("row", { name: /OLD B PATEL/ })).getByRole("button", { name: "Approval page" }));
    expect(await screen.findByText("Made approval pages for 1 applicant: 1 file.")).toBeInTheDocument();
    expect(asked(portal)).toEqual([["a1"]]);
    expect(screen.getByRole("tab", { name: "Published (2)" })).toBeInTheDocument();
  });
});

it("says when the combined file couldn't be saved", () => {
  expect(approvalSummary(result(["a", "b"], { files: 2, combinedFailed: true, noCopy: 1 }))).toBe(
    "Made approval pages for 2 applicants: 2 files. The combined file couldn't be saved. 1 has no folder on this computer, so no copy was saved there.",
  );
});
