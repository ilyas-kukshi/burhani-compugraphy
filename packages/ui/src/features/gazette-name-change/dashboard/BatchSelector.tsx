import type { Batch } from "@bc/contracts";
import type { BatchScope } from "@bc/core";
import styles from "./BatchSelector.module.css";

interface Props {
  batches: Batch[];
  /** Applicants per batch ID. */
  sizes: Record<string, number>;
  selected: BatchScope;
  onSelect: (scope: BatchScope) => void;
}

export function BatchSelector({ batches, sizes, selected, onSelect }: Props) {
  const option = (scope: BatchScope, text: string, size?: number) => (
    <button
      key={scope}
      type="button"
      className={styles.option}
      aria-pressed={selected === scope}
      aria-label={size === undefined ? text : `${text}, ${size} ${size === 1 ? "applicant" : "applicants"}`}
      onClick={() => onSelect(scope)}
    >
      {text}
      {size !== undefined && <span className={styles.size}>{size}</span>}
    </button>
  );

  return (
    <div role="group" aria-label="Batch" className={styles.selector}>
      {option("all", "All applicants")}
      {batches.map((b) => option(b.id, b.name, sizes[b.id] ?? 0))}
    </div>
  );
}
