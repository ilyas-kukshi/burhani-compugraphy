import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { SessionProvider } from "../access/SessionProvider";
import { SettingsPage, type SettingsPageProps } from "./SettingsPage";

function setup(as?: string, props: Partial<SettingsPageProps> = {}) {
  const user = userEvent.setup();
  const backend = new MockBackend();
  backend.portalAccount = undefined;
  const api = new MockApiClient({ backend, ...(as ? { signedInAs: as } : {}) });
  render(
    <SessionProvider api={api} signInButton={() => null}>
      <SettingsPage api={api} {...props} />
    </SessionProvider>,
  );
  return { user, api, backend };
}

// Spec 0005: Settings → Portal account.
describe("Settings: Portal account", () => {
  it("lets an Owner fill in the account holder's details, checking each", async () => {
    const { user, backend } = setup();
    const username = await screen.findByLabelText("Aaple Sarkar username");
    await user.type(username, "burhani");
    await user.type(screen.getByLabelText("Date of birth"), "1967-05-25");
    await user.type(screen.getByLabelText("Email"), "juzar@gmail.com");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter the date of birth as dd/mm/yyyy.")).toBeInTheDocument();
    await user.clear(screen.getByLabelText("Date of birth"));
    await user.type(screen.getByLabelText("Date of birth"), "25/05/1967");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved. Every new application uses these details.")).toBeInTheDocument();
    expect(backend.portalAccount).toMatchObject({ username: "burhani", salutation: "MR", gender: "M", dateOfBirth: "25/05/1967", email: "juzar@gmail.com" });
  });

  it("shows the details read-only to Staff", async () => {
    setup("huzaifa@example.com");
    expect(await screen.findByText("Only an Owner can change these.")).toBeInTheDocument();
    expect(screen.getByLabelText("Aaple Sarkar username")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
  });

  it("offers Refresh lists in the desktop app, with progress", async () => {
    let report: ((done: number, total: number) => void) | undefined;
    let finish: (() => void) | undefined;
    const refreshLists = vi.fn((onProgress: (d: number, t: number) => void) => {
      report = onProgress;
      return new Promise<void>((r) => (finish = r));
    });
    const { user } = setup(undefined, { refreshLists });
    await user.click(await screen.findByRole("button", { name: "Refresh lists" }));
    report!(3, 36);
    expect(await screen.findByText("Reading district 3 of 36…")).toBeInTheDocument();
    finish!();
    await waitFor(() => expect(screen.getByText("Lists refreshed.")).toBeInTheDocument());
  });

  it("has no Refresh lists on the website", async () => {
    setup();
    await screen.findByLabelText("Aaple Sarkar username");
    expect(screen.queryByRole("button", { name: "Refresh lists" })).not.toBeInTheDocument();
  });
});
