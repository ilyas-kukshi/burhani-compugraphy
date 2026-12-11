import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Location } from "@bc/contracts";
import { LocationPicker } from "./LocationPicker";
import { noLocations, testLocations } from "./testing";

function Harness({ onChange }: { onChange?: (l: Location) => void }) {
  const [location, setLocation] = useState<Location>({});
  return (
    <LocationPicker
      source={testLocations}
      value={location}
      onChange={(l) => {
        setLocation(l);
        onChange?.(l);
      }}
    />
  );
}

const pick = async (user: ReturnType<typeof userEvent.setup>, label: string, typed: string, option: string) => {
  await user.click(await screen.findByRole("combobox", { name: label }));
  await user.type(screen.getByRole("combobox", { name: label }), typed);
  await user.click(await screen.findByRole("option", { name: option }));
};

// AC 8 (UI): dependent lists with type-to-search; changing district clears the rest; all optional.
describe("LocationPicker", () => {
  it("offers the district's talukas and the taluka's villages only", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(await screen.findByRole("combobox", { name: "Taluka" })).toBeDisabled();
    await pick(user, "District", "tha", "Thane");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Taluka" })).toBeEnabled());
    await user.click(screen.getByRole("combobox", { name: "Taluka" }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Thane", "Kalyan"]);
    await user.click(screen.getByRole("option", { name: "Thane" }));
    await user.click(screen.getByRole("combobox", { name: "Village" }));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Airoli", "Kalwa", "Koparkhairne"]);
  });

  it("filters as you type and selects with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await pick(user, "District", "thane", "Thane");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Taluka" })).toBeEnabled());
    await pick(user, "Taluka", "tha", "Thane");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Village" })).toBeEnabled());
    await user.click(screen.getByRole("combobox", { name: "Village" }));
    await user.type(screen.getByRole("combobox", { name: "Village" }), "kop");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Koparkhairne"]);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({
      district: { id: "517", name: "Thane" },
      taluka: { id: "4201", name: "Thane" },
      village: { id: "3", name: "Koparkhairne" },
    });
    expect(screen.getByRole("combobox", { name: "Village" })).toHaveValue("Koparkhairne");
  });

  it("clears taluka and village when the district changes", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await pick(user, "District", "thane", "Thane");
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Taluka" })).toBeEnabled());
    await pick(user, "Taluka", "kal", "Kalyan");
    await user.clear(screen.getByRole("combobox", { name: "District" }));
    await pick(user, "District", "pune", "Pune");
    expect(onChange).toHaveBeenLastCalledWith({ district: { id: "521", name: "Pune" } });
    expect(screen.getByRole("combobox", { name: "Taluka" })).toHaveValue("");
  });

  it("explains when the lists haven't been copied yet", async () => {
    render(<LocationPicker source={noLocations} value={{}} onChange={() => {}} />);
    expect(await screen.findByText("District, taluka and village lists aren't loaded yet. You can add them later.")).toBeInTheDocument();
  });
});
