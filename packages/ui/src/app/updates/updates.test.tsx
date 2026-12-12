import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UpdateState } from "@bc/contracts";
import { AboutApp } from "./AboutApp";
import { sampleUpdates } from "./adapter";
import { UpdateNotice } from "./UpdateNotice";
import { useUpdates } from "./useUpdates";

const classes = { section: "", heading: "", intro: "", inline: "", muted: "" };

function Both({ updates }: { updates: ReturnType<typeof sampleUpdates> }) {
  const view = useUpdates(updates);
  return view ? (
    <>
      <UpdateNotice view={view} />
      <AboutApp view={view} classes={classes} />
    </>
  ) : null;
}

// Spec 0007: what the operator sees.
describe("updates", () => {
  it("shows the version and checks on request", async () => {
    const updates = sampleUpdates({ status: "latest" }, "0.1.41");
    const user = userEvent.setup();
    render(<Both updates={updates} />);
    expect(await screen.findByText(/Version 0\.1\.41/)).toBeInTheDocument();
    expect(screen.getByText("You have the latest version.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Check for updates" }));
    expect(updates.calls).toEqual(["check"]);
  });

  it("shows download progress, then Update ready with Restart to update", async () => {
    const updates = sampleUpdates({ status: "idle" });
    const user = userEvent.setup();
    render(<Both updates={updates} />);
    updates.set({ status: "downloading", version: "0.1.42", percent: 40 });
    expect(await screen.findByText("Downloading 0.1.42 (40%)…")).toBeInTheDocument();
    updates.set({ status: "ready", version: "0.1.42" } satisfies UpdateState);
    expect(await screen.findByText(/Update ready \(version 0\.1\.42\)/)).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Restart to update" })[0]!);
    expect(updates.calls).toContain("restart");
  });

  it("waits for a running submission instead of restarting", async () => {
    const updates = sampleUpdates({ status: "ready", version: "0.1.42" });
    updates.restartAnswer = "waiting";
    const user = userEvent.setup();
    render(<Both updates={updates} />);
    await user.click((await screen.findAllByRole("button", { name: "Restart to update" }))[0]!);
    expect((await screen.findAllByText(/Restarts after the submission finishes\./)).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Restart to update" })).not.toBeInTheDocument();
  });

  it("explains why an update couldn't be put in place", async () => {
    render(<Both updates={sampleUpdates({ status: "error", reason: "Move the app to Applications first (it's running from the disk image)." })} />);
    expect(await screen.findByText(/Move the app to Applications first/)).toBeInTheDocument();
  });
});
