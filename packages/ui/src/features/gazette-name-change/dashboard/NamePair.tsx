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

/**
 * The signature element: a name change set like the Gazette notice wording,
 * "hitherto known as … hereafter known as …".
 */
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
      <span className={labelClass}>hitherto</span>
      <FittedName text={fullName(oldName)} tone="old" />
      <span className={labelClass}>hereafter</span>
      <FittedName text={fullName(newName)} tone="new" />
    </div>
  );
}
