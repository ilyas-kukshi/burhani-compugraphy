import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { Dashboard } from "./Dashboard";
import { SessionProvider } from "../../../access/SessionProvider";

const noButton = () => null;

function dashboard(api: MockApiClient) {
  render(
    <SessionProvider api={api} signInButton={noButton}>
      <Dashboard api={api} capabilities={{ desktop: false }} onAction={() => {}} onNewApplicant={() => {}} onSubmitToPortal={async () => {}} />
    </SessionProvider>,
  );
  return userEvent.setup();
}
const tabs = () => within(screen.getByRole("tablist", { name: "Stage" }));

// Spec 0011.
describe("archiving", () => {
  it("asks first, notes the portal is unaffected, hides the applicant, and an Owner restores it from Archived", async () => {
    const api = new MockApiClient({ backend: new MockBackend() });
    const user = dashboard(api);
    await screen.findByRole("tablist", { name: "Stage" });
    expect(screen.queryByRole("button", { name: /^Archived/ })).not.toBeInTheDocument();
    await user.click(tabs().getByRole("tab", { name: /^Submitted \(6\)/ }));
    await user.click(within(screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ })).getByRole("button", { name: "Archive" }));
    const dialog = screen.getByRole("dialog", { name: "Archive RAVI KUMAR VERMA?" });
    expect(dialog).toHaveTextContent("stays on Aaple Sarkar, unpaid. Archiving only hides it here; nothing changes on the portal.");
    await user.type(within(dialog).getByLabelText("Reason (optional)"), "Duplicate entry");
    await user.click(within(dialog).getByRole("button", { name: "Archive" }));
    expect(await screen.findByText("RAVI KUMAR VERMA is archived. Restore it from Archived.")).toBeInTheDocument();
    expect(tabs().getByRole("tab", { name: /^Submitted \(5\)/ })).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: /RAVI KUMAR SHARMA/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Archived (1)" }));
    const list = await screen.findByRole("region", { name: "Archived applicants" });
    const item = await within(list).findByText("RAVI KUMAR VERMA");
    expect(item.closest("li")).toHaveTextContent(/Archived by .*: Duplicate entry/);
    await user.click(within(list).getByRole("button", { name: "Restore" }));
    expect(await within(list).findByText("Nothing is archived.")).toBeInTheDocument();
    await user.click(within(list).getByRole("button", { name: "← Dashboard" }));
    expect(await screen.findByText("RAVI KUMAR VERMA is restored, in Submitted.")).toBeInTheDocument();
    expect(tabs().getByRole("tab", { name: /^Submitted \(6\)/ })).toBeInTheDocument();
    expect((await api.getApplicant("ap-10")).archived).toBeUndefined();
  });

  it("Keep it changes nothing", async () => {
    const api = new MockApiClient({ backend: new MockBackend() });
    const user = dashboard(api);
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: /^Submitted/ }));
    await user.click(within(screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ })).getByRole("button", { name: "Archive" }));
    await user.click(screen.getByRole("button", { name: "Keep it" }));
    expect((await api.getApplicant("ap-10")).archived).toBeUndefined();
  });

  it("lets Staff archive but shows them no Archived list", async () => {
    const backend = new MockBackend();
    const api = new MockApiClient({ backend, signedInAs: "huzaifa@example.com" });
    const user = dashboard(api);
    await screen.findByRole("tablist", { name: "Stage" });
    await user.click(tabs().getByRole("tab", { name: /^Submitted/ }));
    await user.click(within(screen.getByRole("row", { name: /RAVI KUMAR SHARMA/ })).getByRole("button", { name: "Archive" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Archive" }));
    expect(await screen.findByText("RAVI KUMAR VERMA is archived. An Owner can restore it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Archived/ })).not.toBeInTheDocument();
  });
});
