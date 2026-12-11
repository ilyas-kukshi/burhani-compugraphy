import type { Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import type { Person, PermissionName, RoleId, Session } from "@bc/contracts";
import { can, ROLES, type RoleDefinition } from "@bc/core";
import type { Config } from "../config.js";
import { forbidden, unauthenticated } from "../http.js";
import type { Store, StoredPerson } from "../store/types.js";

export const COOKIE = "bc_session";
const DAYS_30 = 30 * 24 * 60 * 60;

export interface AccessDeps {
  config: Config;
  store: Store;
  roles: Record<RoleId, RoleDefinition>;
}

/** The OWNER_EMAIL account is always an active Owner, whatever is stored. */
export function asPerson(stored: StoredPerson, ownerEmail: string): Person {
  const fixedOwner = stored.email === ownerEmail;
  return { ...stored, fixedOwner, ...(fixedOwner ? { role: "owner" as const, active: true } : {}) };
}

export const sessionOf = (person: Person, roles: Record<RoleId, RoleDefinition>): Session => ({ person, permissions: roles[person.role].permissions });

/** Our own 30-day sign-in: holds only the person's ID, so role and active are read fresh each request. */
export const signToken = (personId: string, secret: string) => jwt.sign({}, secret, { subject: personId, expiresIn: DAYS_30 });

export function setSessionCookie(res: Response, token: string, config: Config) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.publicUrl.startsWith("https://"),
    maxAge: DAYS_30 * 1000,
    path: "/",
  });
}

export const clearSessionCookie = (res: Response) => res.clearCookie(COOKIE, { path: "/" });

function tokenFrom(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return (req.cookies as Record<string, string> | undefined)?.[COOKIE];
}

declare module "express-serve-static-core" {
  interface Request {
    person?: Person;
  }
}

/** Every request after this has `req.person`, loaded fresh, or is refused with 401. */
export function requireSignIn({ config, store }: AccessDeps): RequestHandler {
  return async (req, _res, next) => {
    const token = tokenFrom(req);
    if (!token) return next(unauthenticated());
    let personId: string;
    try {
      personId = String((jwt.verify(token, config.jwtSecret) as jwt.JwtPayload).sub);
    } catch {
      return next(unauthenticated());
    }
    const stored = await store.people.byId(personId);
    const person = stored && asPerson(stored, config.ownerEmail);
    if (!person || !person.active) return next(unauthenticated());
    req.person = person;
    next();
  };
}

/** 403 unless the person's role has this permission (scope is checked per record by the route). */
export function requirePermission(action: PermissionName, roles: Record<RoleId, RoleDefinition> = ROLES): RequestHandler {
  return (req, _res, next) => (req.person && can(req.person, action, undefined, roles) ? next() : next(forbidden()));
}
