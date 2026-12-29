import { afterAll, describe } from "vitest";
import { memoryStore } from "../../apps/backend/src/store/memory.js";
import { applicantsContract } from "./applicants.contract.js";
import { documentsContract } from "./documents.contract.js";
import { archiveContract, changeContract, dgpsContract, fileAgainContract, paymentContract, serialContract, submissionContract } from "./submission.contract.js";
import { backendWorld, closeAll, mongoTestStore } from "./backend.js";
import { peopleContract } from "./people.contract.js";
import { sessionContract } from "./session.contract.js";

/**
 * The real backend over HTTP must behave exactly like the sample client (spec 0003 AC 8). Runs on the
 * in-memory store everywhere, and on a real MongoDB when MONGODB_TEST_URI is set (CI, your Mac).
 */
afterAll(closeAll);

const memory = backendWorld(async () => memoryStore());
sessionContract("backend (memory)", memory);
peopleContract("backend (memory)", memory);
applicantsContract("backend (memory)", memory);
documentsContract("backend (memory)", memory);
submissionContract("backend (memory)", memory);
paymentContract("backend (memory)", memory);
changeContract("backend (memory)", memory);
archiveContract("backend (memory)", memory);
dgpsContract("backend (memory)", memory);
serialContract("backend (memory)", memory);
fileAgainContract("backend (memory)", memory);

const uri = process.env.MONGODB_TEST_URI;
describe.skipIf(!uri)("on MongoDB", () => {
  const mongo = backendWorld(() => mongoTestStore(uri!));
  sessionContract("backend (MongoDB)", mongo);
  peopleContract("backend (MongoDB)", mongo);
  applicantsContract("backend (MongoDB)", mongo);
  documentsContract("backend (MongoDB)", mongo);
  submissionContract("backend (MongoDB)", mongo);
  paymentContract("backend (MongoDB)", mongo);
  changeContract("backend (MongoDB)", mongo);
  archiveContract("backend (MongoDB)", mongo);
  dgpsContract("backend (MongoDB)", mongo);
  serialContract("backend (MongoDB)", mongo);
  fileAgainContract("backend (MongoDB)", mongo);
});
