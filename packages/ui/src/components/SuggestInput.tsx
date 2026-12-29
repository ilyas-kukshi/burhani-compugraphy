import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import styles from "./SuggestInput.module.css";

export interface Suggestions {
  /** Whole-field texts to offer for what's typed, best first. */
  suggest: (text: string) => readonly string[];
  /** The text is already complete: still offer more, but don't highlight any. */
  isFinished: (text: string) => boolean;
}

interface Props {
  id: string;
  className?: string | undefined;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  suggestions: Suggestions;
  /** Names the list for screen readers. */
  listLabel: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean | undefined;
  "aria-describedby"?: string | undefined;
}

const NONE = -1;

/**
 * Free text with suggestions (ARIA combobox). Tab, Enter or a click fills the highlighted one and
 * leaves the cursor after a space, to carry on typing. After a fill nothing is highlighted, so the next
 * Tab moves on (spec 0017). To choose only from a list, use SearchSelect.
 */
export function SuggestInput({ id, value, onChange, onBlur, suggestions, listLabel, ...input }: Props) {
  const listId = useId();
  const ref = useRef<HTMLInputElement>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  /** Where the cursor goes once the new value is in: changing the case of typed text would move it to the end. */
  const caret = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(NONE);

  const options = useMemo(() => (open ? suggestions.suggest(value) : []), [open, suggestions, value]);
  const shown = open && options.length > 0;
  const highlighted = shown ? options[active] : undefined;

  useLayoutEffect(() => {
    if (caret.current === undefined || !ref.current) return;
    ref.current.setSelectionRange(caret.current, caret.current);
    if (caret.current === value.length) ref.current.scrollLeft = ref.current.scrollWidth;
    caret.current = undefined;
  }, [value]);

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [highlighted]);

  const show = () => {
    if (open) return;
    setActive(NONE);
    setOpen(true);
  };

  const fill = (text: string) => {
    caret.current = text.length + 1;
    setActive(NONE);
    onChange(`${text} `);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) show();
      else if (e.key === "ArrowDown") setActive((i) => Math.min(options.length - 1, i + 1));
      else setActive((i) => Math.max(0, i - 1));
    } else if ((e.key === "Tab" || e.key === "Enter") && highlighted !== undefined) {
      e.preventDefault();
      fill(highlighted);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const typed = value.trimEnd();
  return (
    <div className={styles.control}>
      <input
        {...input}
        ref={ref}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        {...(highlighted !== undefined ? { "aria-activedescendant": `${listId}-${active}` } : {})}
        autoComplete="off"
        value={value}
        onFocus={show}
        onClick={show}
        onBlur={() => {
          setOpen(false);
          if (value !== value.trim()) onChange(value.trim());
          onBlur();
        }}
        onChange={(e) => {
          const text = e.target.value;
          const at = e.target.selectionStart ?? text.length;
          caret.current = at;
          setOpen(true);
          setActive(text.trim() !== "" && at === text.length && !suggestions.isFinished(text) ? 0 : NONE);
          onChange(text);
        }}
        onKeyDown={onKeyDown}
      />
      {shown && (
        // Not a Tab stop, though it scrolls.
        <ul id={listId} role="listbox" aria-label={listLabel} tabIndex={-1} className={styles.list}>
          {options.map((option, i) => (
            <li
              key={option}
              id={`${listId}-${i}`}
              ref={i === active ? activeRef : undefined}
              role="option"
              aria-selected={i === active}
              className={styles.option}
              // mousedown, not click: fill without the input losing the focus
              onMouseDown={(e) => {
                e.preventDefault();
                fill(option);
              }}
            >
              <span>
                {typed && option.startsWith(typed) ? (
                  <>
                    {typed}
                    <strong>{option.slice(typed.length)}</strong>
                  </>
                ) : (
                  option
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
