import { PIPELINE_STAGES, type Stage } from "@bc/contracts";
import { STAGE_LABELS } from "@bc/core";
import styles from "./PipelineRail.module.css";

interface Props {
  counts: Record<Stage, number>;
  selected: Stage | undefined;
  onSelect: (stage: Stage) => void;
}

/** The six stages as one connected rail; Needs fix hangs off it. Click a stage to filter the list. */
export function PipelineRail({ counts, selected, onSelect }: Props) {
  const stageButton = (stage: Stage, className: string) => (
    <button
      type="button"
      className={className}
      aria-pressed={selected === stage}
      aria-label={`${STAGE_LABELS[stage]}: ${counts[stage]}`}
      data-empty={counts[stage] === 0 || undefined}
      onClick={() => onSelect(stage)}
    >
      <span className={styles.count}>{counts[stage]}</span>
      <span className={styles.label}>{STAGE_LABELS[stage]}</span>
    </button>
  );

  return (
    <nav aria-label="Pipeline" className={styles.pipeline}>
      <ol className={styles.rail}>
        {PIPELINE_STAGES.map((stage) => (
          <li key={stage} className={styles.step}>
            {stageButton(stage, styles.stage!)}
          </li>
        ))}
      </ol>
      <div className={styles.branch}>{stageButton("needs_fix", `${styles.stage} ${styles.fix}`)}</div>
    </nav>
  );
}
