/**
 * @bc/ui: React components shared by the website and the desktop app.
 * Import "@bc/ui/tokens.css" once at the app root.
 */
export { AppShell, type ShellNavItem } from "./components/AppShell";
export { Button } from "./components/Button";
export { Dashboard, type DashboardProps, type Capabilities } from "./features/gazette-name-change/dashboard/Dashboard";
export type { DesktopState } from "./features/gazette-name-change/dashboard/PortalSessionStrip";
