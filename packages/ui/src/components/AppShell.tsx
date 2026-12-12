import type { ReactNode } from "react";
import styles from "./AppShell.module.css";

export interface ShellNavItem {
  id: string;
  label: string;
  current?: boolean;
  onSelect?: () => void;
}

export interface ShellAccount {
  name: string;
  role: string;
  onSignOut: () => void;
}

export interface AppShellProps {
  automations: ShellNavItem[];
  /** Pages outside the automations, e.g. People for the Owner. */
  pages?: ShellNavItem[];
  /** The signed-in person (spec 0003). */
  account?: ShellAccount;
  /** A one-line notice above every page (e.g. an update ready to install). */
  notice?: ReactNode;
  children: ReactNode;
}

function NavList({ label, items }: { label: string; items: ShellNavItem[] }) {
  return (
    <nav aria-label={label} className={styles.nav}>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" className={styles.navItem} aria-current={item.current ? "page" : undefined} onClick={item.onSelect}>
              {item.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Sidebar with the business name, its automations, other pages and who's signed in, plus the page content. */
export function AppShell({ automations, pages = [], account, notice, children }: AppShellProps) {
  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <p className={styles.wordmark}>
          Burhani <span className={styles.wordmarkLine}>Compugraphy</span>
        </p>
        <NavList label="Automations" items={automations} />
        {pages.length > 0 && <NavList label="Manage" items={pages} />}
        {account && (
          <div className={styles.account}>
            <p className={styles.accountName}>
              {account.name} <span className={styles.accountRole}>{account.role}</span>
            </p>
            <button type="button" className={styles.signOut} onClick={account.onSignOut}>
              Sign out
            </button>
          </div>
        )}
      </aside>
      <div className={styles.content}>
        {notice}
        {children}
      </div>
    </div>
  );
}
