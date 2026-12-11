import { createContext, useContext } from "react";
import type { PermissionName, Session } from "@bc/contracts";
import { sessionCan, type Owned } from "@bc/core";

export interface SessionValue {
  session: Session;
  /** May the signed-in person do this (to this applicant)? Same answer the backend gives. */
  can: (action: PermissionName, target?: Owned) => boolean;
  signOut: () => Promise<void>;
  /** Shows the sign-in again over the current page (sign-in ended mid-work); resolves once signed in. */
  reauthenticate: () => Promise<void>;
}

export const SessionContext = createContext<SessionValue | null>(null);

/** The signed-in session, or null outside a SessionProvider (e.g. component tests). */
export const useSession = () => useContext(SessionContext);

/**
 * `can(action, target?)` for screens. Outside a SessionProvider everything is allowed, so components
 * work on their own in tests and previews; the backend still checks every request.
 */
export function useCan(): (action: PermissionName, target?: Owned) => boolean {
  const value = useContext(SessionContext);
  return value ? value.can : () => true;
}

export const canFrom = (session: Session) => (action: PermissionName, target?: Owned) => sessionCan(session, action, target);
