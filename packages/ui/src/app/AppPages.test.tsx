import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { SessionProvider } from "../access/SessionProvider";
import { testLocations } from "../features/gazette-name-change/applicant/testing";
import { samplePortal } from "../features/gazette-name-change/portal/testing";
import { AppPages } from "./AppPages";

function setup(portal = samplePortal("ready")) {
  const user = userEvent.setup();
  const api = new MockApiClient({ backend: new MockBackend() });
  render(
    <SessionProvider api={api} signInButton={() => null}>
      <AppPages api={api} portal={portal} previewDesktop locations={testLocations} loadTemplate={async () => new Uint8Array()} />
    </SessionProvider>,
  );
  return { user, api, portal };
}

afterEach(() => {
  window.location.hash = "";
});

const openTab = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => user.click(await screen.findByRole("tab", { name }));

// Spec 0005: what confirming Submit does, and the fix actions.
describe("submitting from the dashboard (desktop)", () => {
  it("saves a chosen location, names a batch and starts the run with the selected applicants", async () => {
    const { user, api, portal } = setup();
    await openTab(user, /^Ready to submit/);
    await user.click(screen.getByRole("checkbox", { name: "Select ROHAN SANJAY PATIL for submission" }));
    await user.click(screen.getByRole("button", { name: "Submit to portal (1)" }));
    const dialog = within(screen.getByRole("dialog"));
    const submit = dialog.getByRole("button", { name: "Submit 1 to portal" });
    await waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    await waitFor(() => expect(portal.calls.find((c) => c[0] === "submit")).toBeTruthy());
    const [, batchId, ids] = portal.calls.find((c) => c[0] === "submit")!;
    expect(ids).toEqual(["ap-08"]);
    expect((await api.listBatches()).find((b) => b.id === batchId)?.name).toMatch(/^Batch \d+ [A-Z][a-z]{2}$/);
  });

  it("Retry keeps the applicant in its batch", async () => {
    const { user, portal } = setup();
    const swati = await screen.findByRole("row", { name: /SWATI ANIL BHOSALE/ });
    await user.click(within(swati).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(portal.calls).toContainEqual(["submit", "b-2026-12-11", ["ap-23"]]));
  });

  it("Retry while logged out opens the login instead", async () => {
    const { user, portal } = setup(samplePortal("logged_out"));
    const swati = await screen.findByRole("row", { name: /SWATI ANIL BHOSALE/ });
    await user.click(within(swati).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(portal.calls).toContainEqual(["login"]));
    expect(portal.calls.some((c) => c[0] === "submit")).toBe(false);
  });

  it("Check portal: an ID typed in is saved, then the application is finished by it", async () => {
    const { user, api, portal } = setup();
    const sadiq = await screen.findByRole("row", { name: /SADIQ HUSAIN PATEL/ });
    await user.click(within(sadiq).getByRole("button", { name: "Check portal" }));
    const dialog = within(screen.getByRole("dialog", { name: /Check the portal/ }));
    await user.type(dialog.getByLabelText("Application ID, if you found it"), "26514188223960012345");
    await user.click(dialog.getByRole("button", { name: "Save ID and finish" }));
    await waitFor(() => expect(portal.calls).toContainEqual(["submit", "b-2026-12-11", ["ap-26"]]));
    expect((await api.getApplicant("ap-26")).portal).toMatchObject({ applicationId: "26514188223960012345", enteredByHand: true });
  });

  it("shows Settings to everyone", async () => {
    const { user } = setup();
    await user.click(await screen.findByRole("button", { name: "Settings" }));
    expect(await screen.findByRole("heading", { name: "Portal account" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh lists" })).toBeInTheDocument();
  });
});

// Spec 0006: Pay, Receipt and Check payments.
describe("paying from the dashboard (desktop)", () => {
  it("Pay starts the payment for that applicant", async () => {
    const { user, portal } = setup();
    await openTab(user, /^Submitted/);
    const ravi = await screen.findByRole("row", { name: /RAVI KUMAR SHARMA/ });
    await user.click(within(ravi).getByRole("button", { name: "Pay" }));
    expect(portal.calls).toContainEqual(["pay", ["ap-10"]]);
  });

  it("a payment reaching Paid reloads the list, so the row moves to the Paid tab", async () => {
    const { user, api, portal } = setup();
    await openTab(user, /^Submitted/);
    await screen.findByRole("row", { name: /RAVI KUMAR SHARMA/ });
    const list = vi.spyOn(api, "listApplicants");
    // Spec 0016: the payment window's tabs.
    portal.setPayment({ tabs: [{ applicantId: "ap-10", name: "RAVI KUMAR SHARMA", applicationId: "x", step: "qr" }], active: "ap-10" });
    portal.setPayment({ tabs: [{ applicantId: "ap-10", name: "RAVI KUMAR SHARMA", applicationId: "x", step: "paid", message: "Paid on 12/12/2026." }], active: "ap-10" });
    await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  });

  it("Receipt opens the saved receipt", async () => {
    const { user, portal } = setup();
    await openTab(user, /^Paid/);
    const rows = await screen.findAllByRole("button", { name: "Receipt" });
    await user.click(rows[0]!);
    expect(portal.calls.some((c) => c[0] === "openReceipt")).toBe(true);
  });

  it("Check payments reports what moved to Paid", async () => {
    const portal = samplePortal("ready");
    portal.checkPaymentsResult = { paid: 2, receiptsMissing: 1 };
    const { user } = setup(portal);
    await openTab(user, /^Submitted/);
    await user.click(screen.getByRole("button", { name: "Check payments" }));
    expect(await screen.findByText("2 moved to Paid. Aaple Sarkar showed no receipt for 1.")).toBeInTheDocument();
  });
});
