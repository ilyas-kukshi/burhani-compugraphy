import { useEffect, useState } from "react";
import type { DistrictLocations, Location, LocationIndex } from "@bc/contracts";
import { chooseDistrict, chooseTaluka, chooseVillage, talukasOf, villagesOf } from "@bc/core";
import { SearchSelect } from "../../../components/SearchSelect";
import styles from "./LocationPicker.module.css";

/**
 * Where the Aaple Sarkar location lists come from. The host app decides how the files are loaded
 * (website: fetched on demand; desktop: read from disk). `index` resolves undefined until the lists
 * have been copied from the portal.
 */
export interface LocationSource {
  index(): Promise<LocationIndex | undefined>;
  district(id: string): Promise<DistrictLocations>;
}

interface Props {
  source: LocationSource;
  value: Location;
  onChange: (location: Location) => void;
}

/** Optional district → taluka → village, from the portal's own lists (spec 0002). */
export function LocationPicker({ source, value, onChange }: Props) {
  const [index, setIndex] = useState<LocationIndex | undefined | "loading">("loading");
  const [district, setDistrict] = useState<DistrictLocations | undefined>();

  useEffect(() => {
    let live = true;
    source.index().then(
      (i) => live && setIndex(i),
      () => live && setIndex(undefined),
    );
    return () => {
      live = false;
    };
  }, [source]);

  const districtId = value.district?.id;
  useEffect(() => {
    let live = true;
    setDistrict(undefined);
    if (districtId) source.district(districtId).then((d) => live && setDistrict(d), () => {});
    return () => {
      live = false;
    };
  }, [source, districtId]);

  if (index === "loading") return null;
  if (!index) {
    return <p className={styles.note}>District, taluka and village lists aren't loaded yet. You can add them later.</p>;
  }

  return (
    <div className={styles.picker}>
      <SearchSelect label="District" options={index.districts} value={value.district} onChange={(d) => onChange(chooseDistrict(value, d))} placeholder="Type to search" />
      <SearchSelect
        label="Taluka"
        options={district ? talukasOf(district) : []}
        value={value.taluka}
        disabled={!district}
        onChange={(t) => onChange(chooseTaluka(value, t))}
        placeholder={district ? "Type to search" : "Choose a district first"}
      />
      <SearchSelect
        label="Village"
        options={district && value.taluka ? villagesOf(district, value.taluka.id) : []}
        value={value.village}
        disabled={!value.taluka}
        onChange={(v) => onChange(chooseVillage(value, v))}
        placeholder={value.taluka ? "Type to search" : "Choose a taluka first"}
      />
    </div>
  );
}
