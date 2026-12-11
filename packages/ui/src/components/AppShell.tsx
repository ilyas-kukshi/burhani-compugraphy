import type { ReactNode } from "react";
import styles from "./AppShell.module.css";

export interface ShellNavItem {
  id: string;
  label: string;
  current?: boolean;
  onSelect?: () => void;
}

/** Sidebar with the business name and its automations, plus the page content. */
export function AppShell({ automations, children }: { automations: ShellNavItem[]; children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <p className={styles.wordmark}>
          Burhani <span className={styles.wordmarkLine}>Compugraphy</span>
        </p>
        <nav aria-label="Automations" className={styles.nav}>
          <ul>
            {automations.map((item) => (
              <li key={item.id}>
                <button type="button" className={styles.navItem} aria-current={item.current ? "page" : undefined} onClick={item.onSelect}>
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
