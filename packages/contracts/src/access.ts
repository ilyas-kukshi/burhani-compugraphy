/**
 * People, roles and permissions (spec 0003). The rules that use these live in @bc/core (access/).
 */

/** A named action. Checked by the backend on every request and used by screens to hide what's not allowed. */
export const PERMISSION_NAMES = [
  "applicants.view",
  "applicants.create",
  "applicants.edit",
  "applicants.generateForm",
  "applicants.submit",
  "applicants.pay",
  /** Spec 0011: hide an applicant (soft delete). */
  "applicants.archive",
  /** Spec 0011: see archived applicants and bring them back. */
  "applicants.restore",
  "users.manage",
  /** Portal account details in Settings (spec 0005). */
  "settings.manage",
] as const;
export type PermissionName = (typeof PERMISSION_NAMES)[number];

/** "all": every applicant. "own": only applicants the person added themselves. */
export type Scope = "all" | "own";

export const ROLE_IDS = ["owner", "staff"] as const;
export type RoleId = (typeof ROLE_IDS)[number];

/** Who did something, as shown in the app ("Last changed by Ilyas"). */
export interface PersonRef {
  id: string;
  /** Google name, or the email until they've signed in once. */
  name: string;
}

export interface Person {
  id: string;
  /** Lowercased. */
  email: string;
  /** From Google, filled in at the first sign-in. */
  name?: string;
  role: RoleId;
  active: boolean;
  /** True for the OWNER_EMAIL account: always Owner, can't be turned off from the website. */
  fixedOwner: boolean;
  /** ISO 8601. */
  addedAt: string;
  addedBy?: PersonRef;
  /** ISO 8601; absent until the first sign-in. */
  lastSignInAt?: string;
}

/** The signed-in person and what they may do, for screens. */
export interface Session {
  person: Person;
  permissions: Partial<Record<PermissionName, Scope>>;
}

export interface AddPersonRequest {
  email: string;
  role: RoleId;
}

export interface UpdatePersonRequest {
  role?: RoleId;
  active?: boolean;
}

/** Settings the website needs before anyone is signed in. */
export interface PublicConfig {
  googleClientId: string;
}

export interface GoogleSignInRequest {
  /** The ID token Google's sign-in button returns. */
  credential: string;
  /** "cookie" (website, default) or "token" (desktop app: the sign-in is returned in the body). */
  mode?: "cookie" | "token";
}

export interface SignInResponse {
  session: Session;
  /** Only with mode "token". */
  token?: string;
}

/**
 * Desktop sign-in (spec 0004): the website, already signed in, asks for a one-time code bound to the
 * app's PKCE challenge; the app trades the code and its verifier for a 30-day token.
 */
export interface DesktopCodeRequest {
  /** base64url(SHA-256(verifier)). */
  challenge: string;
}
export interface DesktopCodeResponse {
  code: string;
}
export interface DesktopTokenRequest {
  code: string;
  verifier: string;
}
