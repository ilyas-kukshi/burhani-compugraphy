import { describe, expect, it } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MockApiClient, MockBackend, type ApiClient } from "@bc/api-client";
import { SessionProvider } from "./SessionProvider";
import { useSession } from "./SessionContext";

/** Stands in for Google's button: each button "signs in" with a fixed credential. */
const googleButton = (credential: string) => (onCredential: (c: string) => void) => (
  <button type="button" onClick={() => onCredential(credential)}>
    Sign in with Google
  </button>
);

function Signed() {
  const value = useSession()!;
  return (
    <div>
      <p>Signed in as {value.session.person.name}</p>
      <button type="button" onClick={() => void value.signOut()}>
        Sign out
      </button>
    </div>
  );
}

function setup(api: ApiClient, credential = "owner@example.com|Ilyas Kukshiwala", waking = false) {
  const user = userEvent.setup();
  render(
    <SessionProvider api={api} signInButton={googleButton(credential)} waking={waking}>
      <Signed />
    </SessionProvider>,
  );
  return { user };
}

const signedOut = () => new MockApiClient({ backend: new MockBackend(), signedInAs: null });

// AC 13
describe("signing in", () => {
  it("shows the sign-in screen when nobody is signed in, then the app", async () => {
    const { user } = setup(signedOut());
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByText("Only people added by the owner can sign in.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign in with Google" }));
    expect(await screen.findByText("Signed in as Ilyas Kukshiwala")).toBeInTheDocument();
  });

  it("tells a Google account that hasn't been added that it has no access, naming it", async () => {
    const { user } = setup(signedOut(), "stranger@gmail.com|Stranger");
    await user.click(await screen.findByRole("button", { name: "Sign in with Google" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("This Google account (stranger@gmail.com) doesn't have access. Ask the owner to add it.");
  });

  it("goes straight in when already signed in", async () => {
    setup(new MockApiClient());
    expect(await screen.findByText(/Signed in as/)).toBeInTheDocument();
  });
});

// AC 14
describe("signing out", () => {
  it("returns to the sign-in screen and the app's pages are gone", async () => {
    const { user } = setup(new MockApiClient());
    await user.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
  });
});

// AC 16
describe("server waking and unreachable", () => {
  it("says it's starting up while the server wakes", async () => {
    const api = new MockApiClient();
    api.getSession = () => new Promise(() => {});
    setup(api, undefined, true);
    expect(screen.getByRole("status")).toHaveTextContent("Starting up, this takes about a minute…");
  });

  it("offers Try again when the server can't be reached, and it works", async () => {
    const api = new MockApiClient();
    const real = api.getSession.bind(api);
    let fail = true;
    api.getSession = () => (fail ? Promise.reject(new Error("offline")) : real());
    const { user } = setup(api);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server. Check your connection and try again.");
    fail = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/Signed in as/)).toBeInTheDocument();
  });
});

describe("a sign-in that ends mid-work", () => {
  it("asks to sign in again over the page, keeping it, and carries on", async () => {
    const api = new MockApiClient();
    let reauthed = false;
    function Worker() {
      const s = useSession()!;
      return (
        <button
          type="button"
          onClick={async () => {
            await s.reauthenticate();
            reauthed = true;
          }}
        >
          Save
        </button>
      );
    }
    const user = userEvent.setup();
    render(
      <SessionProvider api={api} signInButton={googleButton("owner@example.com")}>
        <Worker />
      </SessionProvider>,
    );
    await user.click(await screen.findByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("dialog", { name: "Sign in again to continue" });
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument(); // the page stays underneath
    await user.click(within(dialog).getByRole("button", { name: "Sign in with Google" }));
    await waitFor(() => expect(reauthed).toBe(true));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
