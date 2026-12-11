import { useRef, type KeyboardEvent } from "react";
import { PIPELINE_STAGES, type Stage } from "@bc/contracts";
import { STAGE_LABELS, type StageCounts } from "@bc/core";
import styles from "./StageTabs.module.css";

type Tab = Stage | "all";
const TABS: Tab[] = ["all", ...PIPELINE_STAGES, "needs_fix"];
const label = (tab: Tab) => (tab === "all" ? "All" : STAGE_LABELS[tab]);

interface Props {
  counts: StageCounts;
  /** undefined = All. */
  selected: Stage | undefined;
  onSelect: (stage: Stage | undefined) => void;
  /** id of the element the tabs filter (the applicant list). */
  controls: string;
}

/** "Stage name (count)" tabs. Exactly one is selected; arrow keys move between them. */
export function StageTabs({ counts, selected, onSelect, controls }: Props) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const current: Tab = selected ?? "all";

  const choose = (tab: Tab) => onSelect(tab === "all" ? undefined : tab);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, Home: -index, End: TABS.length - 1 - index };
    const step = moves[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = (index + step + TABS.length) % TABS.length;
    refs.current[next]?.focus();
    choose(TABS[next]!);
  };

  return (
    <div role="tablist" aria-label="Stage" className={styles.tabs}>
      {TABS.map((tab, i) => (
        <button
          key={tab}
          ref={(el) => void (refs.current[i] = el)}
          type="button"
          role="tab"
          aria-selected={current === tab}
          aria-controls={controls}
          tabIndex={current === tab ? 0 : -1}
          className={styles.tab}
          data-fix={(tab === "needs_fix" && counts.needs_fix > 0) || undefined}
          onClick={() => choose(tab)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {label(tab)} <span className={styles.count}>({counts[tab]})</span>
        </button>
      ))}
    </div>
  );
}
