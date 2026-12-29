import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApplicantSummary } from "@bc/contracts";
import { LinkedFoldersContext } from "../documents/adapter";
import { PreparingChecklist } from "./PreparingChecklist";

const linked: ApplicantSummary = {
  id: "a1",
  oldName: { first: "ANITA", last: "DESAI" },
  newName: { first: "ANITA", last: "PATIL" },
  source: "generated_form",
  stage: "preparing",
  checklist: { detailsMissing: 0, formGenerated: true, documents: { linked: true, checked: 3, total: 9 } },
  updatedAt: "2026-12-12T10:00:00.000Z",
  createdBy: { id: "u1", name: "Ilyas" },
};

// Spec 0004: a folder linked on another computer
describe("documents linked elsewhere", () => {
  it("says so on the desktop and offers Link here", async () => {
    const onAction = vi.fn();
    render(
      <LinkedFoldersContext.Provider value={new Map([["other", { applicantId: "other", folder: "/c/OTHER" }]])}>
        <PreparingChecklist applicant={linked} desktop onAction={onAction} />
      </LinkedFoldersContext.Provider>,
    );
    expect(screen.getByText("Linked on another computer")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Link here" }));
    expect(onAction).toHaveBeenCalledWith("link_folder", linked);
  });

  it("shows the counts when it's linked on this computer", () => {
    render(
      <LinkedFoldersContext.Provider value={new Map([["a1", { applicantId: "a1", folder: "/c/ANITA PATIL" }]])}>
        <PreparingChecklist applicant={linked} desktop onAction={() => {}} />
      </LinkedFoldersContext.Provider>,
    );
    expect(screen.getByText("3 of 9 checked")).toBeInTheDocument();
  });
});
