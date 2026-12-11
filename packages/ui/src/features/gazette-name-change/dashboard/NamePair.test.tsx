import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { NamePair } from "./NamePair";

describe("NamePair", () => {
  it("shows the old name as hitherto and the new name as hereafter", () => {
    render(
      <NamePair
        oldName={{ first: "RAVI", middle: "KUMAR", last: "SHARMA" }}
        newName={{ first: "RAVI", middle: "KUMAR", last: "VERMA" }}
      />,
    );
    expect(screen.getByText("hitherto")).toBeInTheDocument();
    expect(screen.getByText("RAVI KUMAR SHARMA")).toBeInTheDocument();
    expect(screen.getByText("hereafter")).toBeInTheDocument();
    expect(screen.getByText("RAVI KUMAR VERMA")).toBeInTheDocument();
  });

  it("omits a missing middle name without a double space", () => {
    render(<NamePair oldName={{ first: "SUNITA", last: "GAIKWAD" }} newName={{ first: "SUNITA", last: "PAWAR" }} />);
    expect(screen.getByText("SUNITA GAIKWAD")).toBeInTheDocument();
  });
});
