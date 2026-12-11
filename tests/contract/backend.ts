import { HttpApiClient } from "@bc/api-client";
import { normalizeEmail } from "@bc/core";
import { createApp } from "../../apps/backend/src/app.js";
import type { Store } from "../../apps/backend/src/store/types.js";
import { fakeGoogle, listen, testConfig } from "../../apps/backend/src/test/helpers.js";
import { OWNER_EMAIL, type MakeWorld } from "./world.js";

export { closeAll, mongoTestStore } from "../../apps/backend/src/test/helpers.js";

/** The real backend, over HTTP, on the given store. */
export const backendWorld =
  (makeStore: () => Promise<Store>): MakeWorld =>
  async (options = {}) => {
    const store = await makeStore();
    const baseUrl = await listen(createApp({ config: testConfig(), store, verifyGoogle: fakeGoogle, ...(options.roles ? { roles: options.roles } : {}) }));
    const client = () => new HttpApiClient({ baseUrl, auth: "token" });
    return {
      ownerEmail: OWNER_EMAIL,
      async as(email, role = "owner", name) {
        const e = normalizeEmail(email);
        if (e !== OWNER_EMAIL) {
          const existing = await store.people.byEmail(e);
          if (existing) await store.people.update(existing.id, { role, active: true });
          else await store.people.insert({ email: e, role, active: true, addedAt: new Date().toISOString() });
        }
        const api = client();
        await api.signInWithGoogle(name ? `${e}|${name}` : e);
        return api;
      },
      async signedOut() {
        return client();
      },
    };
  };
