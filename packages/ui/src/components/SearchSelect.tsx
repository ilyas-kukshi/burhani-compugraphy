import { useId, useMemo, useState, type KeyboardEvent } from "react";
import styles from "./SearchSelect.module.css";

export interface Option {
  id: string;
  name: string;
}

interface Props {
  label: string;
  options: Option[];
  value: Option | undefined;
  onChange: (option: Option | undefined) => void;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * A searchable single choice (ARIA combobox with a list). Type to filter, arrow keys to move,
 * Enter to choose, Escape to close. Clearing the text clears the choice.
 */
export function SearchSelect({ label, options, value, onChange, disabled = false, placeholder }: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const [query, setQuery] = useState<string | undefined>(undefined); // undefined = not typing
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const shown = useMemo(() => {
    const q = (query ?? "").trim().toLowerCase();
    return q ? options.filter((o) => o.name.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const choose = (option: Option | undefined) => {
    onChange(option);
    setQuery(undefined);
    setOpen(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((i) => Math.max(0, Math.min(shown.length - 1, i + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      const option = shown[active];
      if (option) choose(option);
    } else if (e.key === "Escape") {
      setQuery(undefined);
      setOpen(false);
    }
  };

  const activeId = open && shown[active] ? `${id}-opt-${shown[active].id}` : undefined;

  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <div className={styles.control}>
        <input
          id={id}
          role="combobox"
          className={styles.input}
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          {...(activeId ? { "aria-activedescendant": activeId } : {})}
          autoComplete="off"
          disabled={disabled}
          placeholder={placeholder}
          value={query ?? value?.name ?? ""}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            // Leaving with an empty box clears the choice; otherwise keep the chosen value.
            if (query !== undefined && query.trim() === "") choose(undefined);
            else {
              setQuery(undefined);
              setOpen(false);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
            if (e.target.value === "" && value) onChange(undefined);
          }}
          onKeyDown={onKeyDown}
        />
        {open && !disabled && (
          <ul id={listId} role="listbox" aria-label={label} className={styles.list}>
            {shown.length === 0 ? (
              <li className={styles.none}>No matches</li>
            ) : (
              shown.map((o, i) => (
                <li
                  key={o.id}
                  id={`${id}-opt-${o.id}`}
                  role="option"
                  aria-selected={value?.id === o.id}
                  data-active={i === active || undefined}
                  className={styles.option}
                  // mousedown, not click: choose before the input's blur closes the list
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(o);
                  }}
                >
                  {o.name}
                </li>
              ))
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
