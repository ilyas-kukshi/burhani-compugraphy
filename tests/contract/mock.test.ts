import { MockApiClient, MockBackend } from "@bc/api-client";
import { applicantsContract } from "./applicants.contract.js";
import { documentsContract } from "./documents.contract.js";
import { archiveContract, changeContract, dgpsContract, fileAgainContract, paymentContract, serialContract, submissionContract } from "./submission.contract.js";
import { peopleContract } from "./people.contract.js";
import { sessionContract } from "./session.contract.js";
import { OWNER_EMAIL, type MakeWorld } from "./world.js";

/** The sample-data client must behave exactly like the real backend (spec 0003 AC 8). */
const mockWorld: MakeWorld = async (options = {}) => {
  const backend = new MockBackend({ data: "empty", ownerEmail: OWNER_EMAIL, ...(options.roles ? { roles: options.roles } : {}) });
  return {
    ownerEmail: OWNER_EMAIL,
    async as(email, role = "owner", name) {
      if (email !== OWNER_EMAIL) backend.ensurePerson(email, role, name);
      const api = new MockApiClient({ backend, signedInAs: null });
      await api.signInWithGoogle(name ? `${email}|${name}` : email);
      return api;
    },
    async signedOut() {
      return new MockApiClient({ backend, signedInAs: null });
    },
  };
};

sessionContract("sample data", mockWorld);
peopleContract("sample data", mockWorld);
applicantsContract("sample data", mockWorld);
documentsContract("sample data", mockWorld);
submissionContract("sample data", mockWorld);
paymentContract("sample data", mockWorld);
changeContract("sample data", mockWorld);
archiveContract("sample data", mockWorld);
dgpsContract("sample data", mockWorld);
serialContract("sample data", mockWorld);
fileAgainContract("sample data", mockWorld);
