import type { PersonName } from "@bc/contracts";
import { fullName } from "@bc/core";
import { useFitWidth } from "./useFitWidth";
import styles from "./NamePair.module.css";

function FittedName({ text, tone }: { text: string; tone: "old" | "new" }) {
  const ref = useFitWidth<HTMLSpanElement>(text);
  return (
    <span ref={ref} className={`${styles.name} ${styles[tone]}`} title={text}>
      {text}
    </span>
  );
}

/** The signature element: the old name, quiet, above the new name being published. */
export function NamePair({
  oldName,
  newName,
  labels = "visible",
}: {
  oldName: PersonName;
  newName: PersonName;
  /** "hidden" keeps the words for screen readers but not on screen, for long lists. */
  labels?: "visible" | "hidden";
}) {
  const labelClass = labels === "visible" ? styles.label : "visually-hidden";
  return (
    <div className={styles.pair} data-labels={labels}>
      <span className={labelClass}>Old name</span>
      <FittedName text={fullName(oldName)} tone="old" />
      <span className={labelClass}>New name</span>
      <FittedName text={fullName(newName)} tone="new" />
    </div>
  );
}
