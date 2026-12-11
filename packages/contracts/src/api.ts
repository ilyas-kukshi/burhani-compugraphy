/** How every API error looks on the wire (spec 0003). */
export const API_ERROR_CODES = [
  /** 401: not signed in, or the sign-in ended. */
  "unauthenticated",
  /** 403: signed in, but the role doesn't allow it. */
  "forbidden",
  /** 403 at sign-in: Google confirmed the account, but it hasn't been added or is turned off. */
  "no_access",
  /** 404: doesn't exist, or is outside the person's scope. */
  "not_found",
  /** 422: details aren't valid; `fields` has a message per field. */
  "invalid",
  /** 409: someone else saved a newer version first. */
  "conflict",
  /** 500 and anything unexpected. */
  "server_error",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    fields?: Record<string, string>;
  };
}

/** The messages people see for each code, kept in one place for the backend and clients. */
export const API_MESSAGES = {
  forbidden: "You don't have access to do this.",
  conflict: "Someone else changed this applicant while you were editing. Reload to see their changes, then make yours again.",
  notFound: "This doesn't exist, or you don't have access to it.",
  unauthenticated: "Please sign in.",
  noAccess: (email: string) => `This Google account (${email}) doesn't have access. Ask the owner to add it.`,
  invalid: "Some details aren't valid.",
} as const;
