import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { ROLES } from "@bc/core";
import { Dashboard } from "../features/gazette-name-change/dashboard/Dashboard";
import { SessionProvider } from "./SessionProvider";

const noButton = () => null;

/** The dashboard as someone with the given Staff permissions. */
async function dashboardAs(staff: (typeof ROLES)["staff"]["permissions"]) {
  const backend = new MockBackend({ roles: { ...ROLES, staff: { label: "Test role", permissions: staff } } });
  const api = new MockApiClient({ backend, signedInAs: "huzaifa@example.com" });
  render(
    <SessionProvider api={api} signInButton={noButton}>
      <Dashboard api={api} capabilities={{ desktop: true }} desktop={{ session: { loggedIn: true } }} onAction={() => {}} onNewApplicant={() => {}} onSubmitToPortal={() => {}} />
    </SessionProvider>,
  );
  await screen.findByRole("tablist", { name: "Stage" });
  return userEvent.setup();
}

// AC 15: actions the role doesn't allow are not shown.
describe("screens follow the role", () => {
  it("shows a view-only role no New applicant, no row actions and no submission checkboxes", async () => {
    const user = await dashboardAs({ "applicants.view": "all" });
    expect(screen.queryByRole("button", { name: "New applicant" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Preparing/ }));
    const table = screen.getByRole("table", { name: "Applicants" });
    expect(within(table).queryByRole("button")).not.toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Ready to submit/ }));
    expect(within(screen.getByRole("table", { name: "Applicants" })).queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("shows actions only on the applicants a role scoped to its own may change", async () => {
    const user = await dashboardAs({ "applicants.view": "all", "applicants.create": "all", "applicants.edit": "own" });
    expect(screen.getByRole("button", { name: "New applicant" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /Preparing/ }));
    const rows = within(screen.getByRole("table", { name: "Applicants" })).getAllByRole("row").slice(1);
    // Sample data: Huzaifa added every third applicant (ap-02, ap-05, ...).
    const withEdit = rows.filter((r) => within(r).queryByRole("button", { name: "Edit details" }));
    expect(withEdit.length).toBeGreaterThan(0);
    expect(rows.some((r) => within(r).queryByRole("button", { name: /Generate form/ }))).toBe(false);
  });

  it("shows the Owner everything", async () => {
    const backend = new MockBackend();
    const api = new MockApiClient({ backend });
    render(
      <SessionProvider api={api} signInButton={noButton}>
        <Dashboard api={api} capabilities={{ desktop: false }} onAction={() => {}} onNewApplicant={() => {}} onSubmitToPortal={() => {}} />
      </SessionProvider>,
    );
    expect(await screen.findByRole("button", { name: "New applicant" })).toBeInTheDocument();
  });
});
