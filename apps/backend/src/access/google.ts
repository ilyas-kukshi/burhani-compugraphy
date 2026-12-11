import { OAuth2Client } from "google-auth-library";

/** Who Google says signed in. */
export interface GoogleIdentity {
  email: string;
  name?: string;
}

/** Checks the ID token from Google's sign-in button; throws if it isn't valid for our app. Replaced by a fake in tests. */
export type VerifyGoogle = (credential: string) => Promise<GoogleIdentity>;

export function googleVerifier(clientId: string): VerifyGoogle {
  const client = new OAuth2Client(clientId);
  return async (credential) => {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const payload = ticket.getPayload();
    if (!payload?.email || payload.email_verified !== true) throw new Error("Google account email isn't verified.");
    return { email: payload.email, ...(payload.name ? { name: payload.name } : {}) };
  };
}
