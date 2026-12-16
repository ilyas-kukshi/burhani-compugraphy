/**
 * Settings, all from the environment (decoupling rule 9). The service refuses to start without the
 * required ones; there are no fallback values (spec 0003).
 */
export interface Config {
  mongodbUri: string;
  jwtSecret: string;
  /** e.g. https://burhani-compugraphy.vercel.app. Decides whether the cookie is Secure; a long-running server also calls PUBLIC_URL/api/health to keep awake. */
  publicUrl: string;
  googleClientId: string;
  /** Always allowed in as Owner, and can't be turned off from the website. Lowercased. */
  ownerEmail: string;
  port: number;
  /** Folder of the built website, served at every non-/api path. Optional in development. */
  webDist?: string;
  /** Vercel sends it to scheduled jobs (spec 0012); without it the jobs refuse to run. */
  cronSecret?: string;
}

export const REQUIRED_SETTINGS = ["MONGODB_URI", "JWT_SECRET", "PUBLIC_URL", "GOOGLE_CLIENT_ID", "OWNER_EMAIL"] as const;

export class ConfigError extends Error {
  constructor(readonly missing: string[]) {
    super(`Missing settings: ${missing.join(", ")}. Set them in the environment (Vercel: Project Settings, Environment Variables).`);
    this.name = "ConfigError";
  }
}

export function readConfig(env: Record<string, string | undefined>): Config {
  const missing = REQUIRED_SETTINGS.filter((name) => !env[name]?.trim());
  if (missing.length) throw new ConfigError(missing);
  const value = (name: (typeof REQUIRED_SETTINGS)[number]) => env[name]!.trim();
  const webDist = env.WEB_DIST?.trim();
  return {
    mongodbUri: value("MONGODB_URI"),
    jwtSecret: value("JWT_SECRET"),
    publicUrl: value("PUBLIC_URL").replace(/\/+$/, ""),
    googleClientId: value("GOOGLE_CLIENT_ID"),
    ownerEmail: value("OWNER_EMAIL").toLowerCase(),
    port: Number(env.PORT ?? 8080),
    ...(webDist ? { webDist } : {}),
    ...(env.CRON_SECRET?.trim() ? { cronSecret: env.CRON_SECRET.trim() } : {}),
  };
}
