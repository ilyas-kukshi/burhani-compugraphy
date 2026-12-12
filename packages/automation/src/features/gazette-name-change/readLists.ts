import type { Place } from "@bc/contracts";
import type { LocationLevel } from "@bc/core";
import { optionsOf, type PortalPage } from "../../page.js";
import { paths, sel, type PortalUrls } from "./portal.js";

/**
 * Refresh lists (spec 0005, "Location lists"): every district, taluka and village, read from the portal
 * the way its own form reads them. Needs the portal ready (logged in, service opened). Takes minutes.
 */
export async function readAllLists(
  page: PortalPage,
  urls: PortalUrls,
  onList: (level: LocationLevel, parentId: string | undefined, options: Place[]) => void,
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  await page.goto(urls.gazette + paths.form, 60_000);
  const districts = (await optionsOf(page, sel.district)).map((o) => ({ id: o.value, name: o.text }));
  if (districts.length === 0) throw new Error("The portal's district list didn't load.");
  onList("district", undefined, districts);
  const read = (id: string, key: "SubDistrict" | "Village") =>
    page.evaluate<Place[]>(
      `async ([id, key]) => {
        const r = await fetch("/Religion/FillDropDownList?id=" + encodeURIComponent(id) + "&key=" + key, { credentials: "include" });
        if (!r.ok) throw new Error("List " + key + " " + id + ": " + r.status);
        return (await r.json()).map((o) => ({ id: String(o.Value), name: String(o.Text).trim() })).filter((o) => o.id && o.id !== "0" && o.id !== "-1");
      }`,
      [id, key],
    );
  for (let i = 0; i < districts.length; i++) {
    const district = districts[i]!;
    const talukas = await read(district.id, "SubDistrict");
    onList("taluka", district.id, talukas);
    for (const taluka of talukas) onList("village", taluka.id, await read(taluka.id, "Village"));
    onProgress?.(i + 1, districts.length);
  }
}
