import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend } from "@bc/api-client";
import { SessionProvider } from "../access/SessionProvider";
import { PeoplePage } from "./PeoplePage";

function setup(confirm = vi.fn(() => true)) {
  const user = userEvent.setup();
  const api = new MockApiClient({ backend: new MockBackend() }); // signed in as the sample Owner
  render(
    <SessionProvider api={api} signInButton={() => null}>
      <PeoplePage api={api} confirm={confirm} />
    </SessionProvider>,
  );
  return { user, api, confirm };
}

const table = () => screen.findByRole("table", { name: "People" });
const rowOf = async (text: string) => within(await table()).getByText(text).closest("tr")!;

// AC 19
describe("People page", () => {
  it("lists everyone with role, status and last sign-in", async () => {
    setup();
    const huzaifa = await rowOf("Huzaifa");
    expect(huzaifa).toHaveTextContent("huzaifa@example.com");
    expect(within(huzaifa).getByRole("combobox", { name: "Role for Huzaifa" })).toHaveValue("staff");
    expect(huzaifa).toHaveTextContent("Active");
    expect(huzaifa).toHaveTextContent("Signed in 9 Dec");
    expect(await rowOf("murtuza@example.com")).toHaveTextContent("Not yet signed in");
    expect(await rowOf("Former agent")).toHaveTextContent("Turned off");
  });

  it("adds a person, confirming they can sign in now", async () => {
    const { user } = setup();
    await table();
    await user.click(screen.getByRole("button", { name: "Add person" }));
    const form = screen.getByRole("form", { name: "Add person" });
    await user.type(within(form).getByLabelText("Google email"), "Taher@Example.com");
    await user.click(within(form).getByRole("button", { name: "Add" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Added taher@example.com. They can sign in with Google now.");
    expect(await rowOf("taher@example.com")).toHaveTextContent("Not yet signed in");
  });

  it("shows why an email can't be added, beside the field", async () => {
    const { user } = setup();
    await table();
    await user.click(screen.getByRole("button", { name: "Add person" }));
    const form = screen.getByRole("form", { name: "Add person" });
    await user.type(within(form).getByLabelText("Google email"), "HUZAIFA@example.com");
    await user.click(within(form).getByRole("button", { name: "Add" }));
    expect(await within(form).findByText("This email has already been added.")).toBeInTheDocument();
    expect(within(form).getByLabelText("Google email")).toHaveAttribute("aria-invalid", "true");
  });

  it("changes a role", async () => {
    const { user } = setup();
    await user.selectOptions(within(await rowOf("Huzaifa")).getByRole("combobox", { name: "Role for Huzaifa" }), "owner");
    expect(await screen.findByRole("status")).toHaveTextContent("Huzaifa is now Owner.");
  });

  it("asks before turning someone off, and does nothing if you say no", async () => {
    const no = vi.fn(() => false);
    const { user } = setup(no);
    await user.click(within(await rowOf("Huzaifa")).getByRole("button", { name: "Turn off" }));
    expect(no).toHaveBeenCalledWith("Turn off Huzaifa? They'll be signed out and can't sign in until turned on again.");
    expect(await rowOf("Huzaifa")).toHaveTextContent("Active");
  });

  it("turns people off and on", async () => {
    const { user } = setup();
    await user.click(within(await rowOf("Huzaifa")).getByRole("button", { name: "Turn off" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Turned off Huzaifa.");
    await user.click(within(await rowOf("Huzaifa")).getByRole("button", { name: "Turn on" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Turned on Huzaifa.");
  });

  it("shows the OWNER_EMAIL account as set in Render, with no controls", async () => {
    setup();
    const owner = await rowOf("Ilyas Kukshiwala");
    expect(owner).toHaveTextContent("Set in Vercel");
    expect(within(owner).queryByRole("button")).not.toBeInTheDocument();
    expect(within(owner).queryByRole("combobox")).not.toBeInTheDocument();
  });
});
