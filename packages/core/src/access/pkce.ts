/**
 * PKCE for desktop sign-in (spec 0004): the app keeps a random verifier and sends only its challenge,
 * base64url(SHA-256(verifier)); a code can be traded only together with the verifier. Uses Web Crypto,
 * available in browsers and in Node.
 */
interface SubtleLike {
  digest(algorithm: string, data: Uint8Array): Promise<ArrayBuffer>;
}
interface CryptoLike {
  subtle: SubtleLike;
  getRandomValues<T extends Uint8Array>(array: T): T;
}
const webCrypto = () => (globalThis as unknown as { crypto: CryptoLike }).crypto;

export const base64url = (bytes: Uint8Array) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** A fresh random verifier (43 characters). */
export const newVerifier = () => base64url(webCrypto().getRandomValues(new Uint8Array(32)));

export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await webCrypto().subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(digest));
}

/** Verifiers and challenges: 43–128 URL-safe characters. */
export const isPkceValue = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43,128}$/.test(value);
