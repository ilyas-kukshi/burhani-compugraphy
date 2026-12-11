/** Test helpers for the backend: a fake Google, test settings, servers on a free port, throwaway databases. */
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import type { createApp } from "../app.js";
import type { Config } from "../config.js";
import { mongoStore } from "../store/mongo.js";
import type { Store } from "../store/types.js";
import type { VerifyGoogle } from "../access/google.js";
/** The OWNER_EMAIL used in tests. */
export const OWNER_EMAIL = "owner@example.com";

/** Stands in for Google in tests: the credential is "email|Name"; "invalid" fails like a bad token. */
export const fakeGoogle: VerifyGoogle = async (credential) => {
  if (credential === "invalid") throw new Error("bad token");
  const [email = "", name] = credential.split("|");
  return { email, ...(name ? { name } : {}) };
};

export const testConfig = (over: Partial<Config> = {}): Config => ({
  mongodbUri: "unused",
  jwtSecret: "test-secret-0123456789",
  publicUrl: "http://localhost",
  googleClientId: "test-client.apps.googleusercontent.com",
  ownerEmail: OWNER_EMAIL,
  port: 0,
  ...over,
});

const open: Array<() => Promise<void>> = [];

/** Closes every server and database the tests opened. Call from afterAll. */
export async function closeAll() {
  await Promise.all(open.splice(0).map((close) => close()));
}

export async function listen(app: ReturnType<typeof createApp>): Promise<string> {
  const server: Server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  open.push(() => new Promise((resolve) => server.close(() => resolve())));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

/** A fresh, empty database for one test world; dropped at the end. Needs MONGODB_TEST_URI. */
export async function mongoTestStore(uri: string): Promise<Store> {
  const connection = await mongoose.createConnection(uri, { dbName: `bc_test_${randomBytes(6).toString("hex")}` }).asPromise();
  open.push(async () => {
    await connection.dropDatabase();
    await connection.close();
  });
  return mongoStore(connection);
}

