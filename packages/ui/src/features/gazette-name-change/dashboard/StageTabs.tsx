import { useRef, type KeyboardEvent } from "react";
import { PIPELINE_STAGES, type Stage } from "@bc/contracts";
import { STAGE_LABELS, type StageCounts } from "@bc/core";
import styles from "./StageTabs.module.css";

/** Needs fix first: blocked applicants are what the operator should see first. */
const TABS: Stage[] = ["needs_fix", ...PIPELINE_STAGES];

interface Props {
  counts: StageCounts;
  selected: Stage;
  onSelect: (stage: Stage) => void;
  /** id of the element the tabs filter (the applicant list). */
  controls: string;
  /** While searching all stages, the selected tab is shown faded: it isn't filtering the results. */
  inactive?: boolean;
}

/** "Stage name (count)" tabs, Needs fix first. Exactly one is selected; arrow keys move between them. */
export function StageTabs({ counts, selected, onSelect, controls, inactive = false }: Props) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: TABS.length - 1 - index };
    const step = moves[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (index + step + TABS.length) % TABS.length;
    refs.current[next]?.focus();
    onSelect(TABS[next]!);
  };

  return (
    <div role="tablist" aria-label="Stage" className={styles.tabs} data-inactive={inactive || undefined}>
      {TABS.map((tab, i) => (
        <button
          key={tab}
          ref={(el) => void (refs.current[i] = el)}
          type="button"
          role="tab"
          aria-selected={selected === tab}
          aria-controls={controls}
          tabIndex={selected === tab ? 0 : -1}
          className={styles.tab}
          data-fix={(tab === "needs_fix" && counts.needs_fix > 0) || undefined}
          onClick={() => onSelect(tab)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {STAGE_LABELS[tab]} <span className={styles.count}>({counts[tab]})</span>
        </button>
      ))}
    </div>
  );
}
