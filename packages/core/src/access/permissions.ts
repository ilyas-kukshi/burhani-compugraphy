import { PERMISSION_NAMES, type PermissionName, type RoleId, type Scope } from "@bc/contracts";

/**
 * Roles and what they may do (spec 0003, RBAC). The backend checks `can` on every request; screens use
 * the same answers to hide what a role can't do. Adding a role (e.g. an Agent with "own" scope) is an
 * entry here plus tests; endpoints and screens already ask `can(person, action, applicant)`.
 */
export interface RoleDefinition {
  label: string;
  permissions: Partial<Record<PermissionName, Scope>>;
}

const everything = (except: PermissionName[] = []): Partial<Record<PermissionName, Scope>> =>
  Object.fromEntries(PERMISSION_NAMES.filter((p) => !except.includes(p)).map((p) => [p, "all" as Scope]));

export const ROLES: Record<RoleId, RoleDefinition> = {
  owner: { label: "Owner", permissions: everything() },
  staff: { label: "Staff", permissions: everything(["users.manage"]) },
};

/** The parts of a person the rules need. */
export interface Actor {
  id: string;
  role: RoleId;
  active: boolean;
}

/** Something that belongs to whoever added it. */
export interface Owned {
  createdBy: { id: string };
}

export const roleLabel = (role: RoleId) => ROLES[role].label;

export const permissionsOf = (role: RoleId, roles: Record<RoleId, RoleDefinition> = ROLES) => roles[role].permissions;

/**
 * May this person do `action`? With `target`, also checks the scope: "own" covers only what they added.
 * A turned-off person may do nothing.
 */
export function can(actor: Actor, action: PermissionName, target?: Owned, roles: Record<RoleId, RoleDefinition> = ROLES): boolean {
  if (!actor.active) return false;
  const scope = roles[actor.role]?.permissions[action];
  if (!scope) return false;
  if (!target || scope === "all") return true;
  return target.createdBy.id === actor.id;
}
