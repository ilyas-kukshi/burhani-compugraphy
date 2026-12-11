import { describe, expect, it } from "vitest";
import { isPkceValue, newVerifier, pkceChallenge } from "./pkce.js";

describe("PKCE", () => {
  it("matches the RFC 7636 example", async () => {
    expect(await pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("makes new verifiers that are valid PKCE values", () => {
    const v = newVerifier();
    expect(isPkceValue(v)).toBe(true);
    expect(newVerifier()).not.toBe(v);
    expect(isPkceValue("too-short")).toBe(false);
  });
});
