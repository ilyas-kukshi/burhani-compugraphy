import { describe, expect, it } from "vitest";
import { ConfigError, readConfig, REQUIRED_SETTINGS } from "./config.js";

const full = { MONGODB_URI: "mongodb://x", JWT_SECRET: "s", PUBLIC_URL: "https://bc.onrender.com/", GOOGLE_CLIENT_ID: "id", OWNER_EMAIL: " Owner@Gmail.com " };

// AC 4
describe("settings", () => {
  it("refuses to start without each required setting, naming what's missing", () => {
    for (const name of REQUIRED_SETTINGS) {
      const env = { ...full, [name]: " " };
      expect(() => readConfig(env)).toThrow(ConfigError);
      expect(() => readConfig(env)).toThrow(name);
    }
  });

  it("reads them, tidying the address and the owner email", () => {
    const c = readConfig({ ...full, PORT: "10000" });
    expect(c).toMatchObject({ publicUrl: "https://bc.onrender.com", ownerEmail: "owner@gmail.com", port: 10000 });
    expect(c.webDist).toBeUndefined();
  });
});
