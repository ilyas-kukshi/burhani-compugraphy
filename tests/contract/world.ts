import type { RoleId } from "@bc/contracts";
import type { RoleDefinition } from "@bc/core";
import type { ApiClient } from "@bc/api-client";

/**
 * One backend (real or sample) shared by several signed-in people, for the contract suites.
 * Sign-in is faked the same way on both: the Google credential is "email|Name".
 */
export interface World {
  ownerEmail: string;
  /** A client signed in as this email; the person is added with this role first if needed. */
  as(email: string, role?: RoleId, name?: string): Promise<ApiClient>;
  /** A client nobody is signed in on yet. */
  signedOut(): Promise<ApiClient>;
}

export interface WorldOptions {
  roles?: Record<RoleId, RoleDefinition>;
}

export type MakeWorld = (options?: WorldOptions) => Promise<World>;

export const OWNER_EMAIL = "owner@example.com";
