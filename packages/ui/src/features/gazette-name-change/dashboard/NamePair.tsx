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
export function NamePair({ oldName, newName }: { oldName: PersonName; newName: PersonName }) {
  return (
    <div className={styles.pair}>
      <span className={styles.label}>hitherto</span>
      <FittedName text={fullName(oldName)} tone="old" />
      <span className={styles.label}>hereafter</span>
      <FittedName text={fullName(newName)} tone="new" />
    </div>
  );
}
