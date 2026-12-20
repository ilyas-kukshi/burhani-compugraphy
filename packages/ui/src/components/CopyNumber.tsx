import { useEffect, useRef, useState } from "react";
import styles from "./CopyNumber.module.css";

interface Props {
  /** The number as shown and copied, e.g. "2651990042239600379050" or "M-26489296". */
  value: string;
  /** What it is, for the button's name and the screen-reader message: "Application number". */
  label: string;
  className?: string | undefined;
}

/**
 * Spec 0014: a number that copies itself when tapped (or Enter / Space), then says "Copied" for a moment.
 * It only copies: it never opens anything.
 */
export function CopyNumber({ value, label, className }: Props) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <span className={[styles.wrap, className].filter(Boolean).join(" ")}>
      <button
        type="button"
        className={styles.number}
        aria-label={`Copy ${label.toLowerCase()} ${value}`}
        title="Copy"
        onClick={(e) => {
          e.stopPropagation();
          e.preventDefault();
          const done = () => {
            setCopied(true);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), 1500);
          };
          void navigator.clipboard?.writeText(value).then(done, done);
        }}
      >
        {value}
      </button>
      <span className={styles.copied} role="status" aria-live="polite">
        {copied ? <span aria-label={`${label} copied`}>Copied</span> : null}
      </span>
    </span>
  );
}
