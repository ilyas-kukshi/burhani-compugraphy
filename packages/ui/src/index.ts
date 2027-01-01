/**
 * @bc/ui: React components shared by the website and the desktop app.
 * Import "@bc/ui/tokens.css" once at the app root.
 */
export { AppShell, type AppShellProps, type ShellAccount, type ShellNavItem } from "./components/AppShell";
export { Button } from "./components/Button";
export { Dashboard, type DashboardProps, type Capabilities } from "./features/gazette-name-change/dashboard/Dashboard";
export type { ApprovalPagesResult, ApprovalRequest, DesktopPortal, GazettePagesResult, GazetteRequest } from "./features/gazette-name-change/portal/adapter";
export { samplePortal, type SamplePortal } from "./features/gazette-name-change/portal/testing";
export { PayTabs } from "./features/gazette-name-change/portal/PayTabs";
export { SettingsPage, type SettingsPageProps } from "./settings/SettingsPage";
export { ApplicantPage, type ApplicantPageProps } from "./features/gazette-name-change/applicant/ApplicantPage";
export { type LocationSource } from "./features/gazette-name-change/applicant/LocationPicker";
export { SessionProvider, type SessionProviderProps } from "./access/SessionProvider";
export { useSession, useCan, type SessionValue } from "./access/SessionContext";
export { SignInPage } from "./access/SignInPage";
export { PeoplePage, type PeoplePageProps } from "./people/PeoplePage";
export { DocumentsPage, type DocumentsPageProps } from "./features/gazette-name-change/documents/DocumentsPage";
export { LinkedFoldersContext, type DesktopDocuments } from "./features/gazette-name-change/documents/adapter";
export { AppPages, readRoute, type AppPagesProps } from "./app/AppPages";
export { sampleUpdates, type DesktopUpdates } from "./app/updates/adapter";
