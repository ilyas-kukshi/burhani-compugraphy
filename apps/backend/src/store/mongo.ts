import mongoose, { Schema, Types } from "mongoose";
import type { Applicant, Batch, DgpsCheckRun, PortalAccount } from "@bc/contracts";
import type { DesktopCode, Store, StoredPerson } from "./types.js";

/**
 * MongoDB (Atlas) store. Documents keep the contract's shapes, so the records the rules in @bc/core
 * produce are stored as they are; `_id` is the record's `id`.
 */
const PersonSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: String,
    role: { type: String, required: true },
    active: { type: Boolean, required: true },
    addedAt: { type: String, required: true },
    addedBy: { id: String, name: String },
    lastSignInAt: String,
  },
  { versionKey: false },
);

/** Applicant details are stored as given (validated by @bc/core before saving). */
const ApplicantSchema = new Schema(
  {
    version: { type: Number, required: true },
    createdBy: { id: String, name: String },
    stage: { type: String, required: true, index: true },
  },
  { strict: false, versionKey: false, minimize: false },
);

/** One-time desktop sign-in codes; MongoDB removes them after they expire. */
const DesktopCodeSchema = new Schema(
  {
    _id: { type: String },
    personId: { type: String, required: true },
    challenge: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { versionKey: false },
);

/** Batches of applicants submitted together (spec 0005). */
const BatchSchema = new Schema(
  {
    name: { type: String, required: true },
    createdAt: { type: String, required: true, index: true },
    createdBy: { id: String, name: String },
  },
  { versionKey: false },
);

/** One document per setting, keyed by name. */
const SettingSchema = new Schema({ _id: { type: String }, value: { type: Schema.Types.Mixed } }, { versionKey: false, minimize: false });

type Doc = Record<string, unknown> & { _id: Types.ObjectId };

const toPerson = (d: Doc | null): StoredPerson | undefined => {
  if (!d) return undefined;
  const { _id, addedBy, ...rest } = d as Doc & { addedBy?: { id?: string; name?: string } };
  return { ...(rest as Omit<StoredPerson, "id" | "addedBy">), id: String(_id), ...(addedBy?.id ? { addedBy: { id: addedBy.id, name: addedBy.name ?? "" } } : {}) };
};

const toApplicant = (d: Doc | null): Applicant | undefined => {
  if (!d) return undefined;
  const { _id, ...rest } = d;
  return { ...(rest as unknown as Omit<Applicant, "id">), id: String(_id) };
};

const isObjectId = (id: string) => Types.ObjectId.isValid(id) && String(new Types.ObjectId(id)) === id;

export function mongoStore(connection: mongoose.Connection): Store {
  const People = connection.model("Person", PersonSchema, "people");
  const Applicants = connection.model("Applicant", ApplicantSchema, "gazette_name_change_applicants");
  const Codes = connection.model("DesktopCode", DesktopCodeSchema, "desktop_sign_in_codes");
  const Batches = connection.model("Batch", BatchSchema, "gazette_name_change_batches");
  const Settings = connection.model("Setting", SettingSchema, "settings");
  return {
    batches: {
      async list() {
        const docs = await Batches.find().sort({ createdAt: -1, _id: -1 }).lean<Array<Doc & { name: string; createdAt: string; createdBy?: { id: string; name: string } }>>();
        return docs.map(({ _id, ...rest }) => ({ ...rest, id: String(_id) }) as Batch);
      },
      async insert(batch) {
        const created = await Batches.create(batch);
        const { _id, ...rest } = created.toObject() as Doc;
        return { ...(rest as Omit<Batch, "id">), id: String(_id) };
      },
    },
    settings: {
      async portalAccount() {
        const found = await Settings.findById("portal_account").lean<{ value?: PortalAccount }>();
        return found?.value ?? undefined;
      },
      async savePortalAccount(account) {
        await Settings.updateOne({ _id: "portal_account" }, { $set: { value: account } }, { upsert: true });
      },
      async lastDgpsCheck() {
        const found = await Settings.findById("dgps_check").lean<{ value?: DgpsCheckRun }>();
        return found?.value ?? undefined;
      },
      async saveDgpsCheck(run) {
        await Settings.updateOne({ _id: "dgps_check" }, { $set: { value: run } }, { upsert: true });
      },
      async nextSerial() {
        const doc = await Settings.collection.findOneAndUpdate({ _id: "serial_gazz" as never }, { $inc: { value: 1 } }, { upsert: true, returnDocument: "after" });
        return Number((doc as { value?: unknown } | null)?.value);
      },
      async raiseSerial(atLeast) {
        await Settings.collection.updateOne({ _id: "serial_gazz" as never }, { $max: { value: atLeast } }, { upsert: true });
      },
    },
    desktopCodes: {
      async put(code, entry) {
        await Codes.create({ _id: code, personId: entry.personId, challenge: entry.challenge, expiresAt: new Date(entry.expiresAt) });
      },
      async take(code) {
        const found = await Codes.findOneAndDelete({ _id: code }).lean<{ personId: string; challenge: string; expiresAt: Date }>();
        return found ? ({ personId: found.personId, challenge: found.challenge, expiresAt: found.expiresAt.getTime() } satisfies DesktopCode) : undefined;
      },
    },
    people: {
      async list() {
        return (await People.find().sort({ addedAt: 1 }).lean<Doc[]>()).map((d) => toPerson(d)!);
      },
      async byId(id) {
        return isObjectId(id) ? toPerson(await People.findById(id).lean<Doc>()) : undefined;
      },
      async byEmail(email) {
        return toPerson(await People.findOne({ email }).lean<Doc>());
      },
      async insert(person) {
        const created = await People.create(person);
        return toPerson(created.toObject() as Doc)!;
      },
      async update(id, patch) {
        if (!isObjectId(id)) return undefined;
        return toPerson(await People.findByIdAndUpdate(id, { $set: patch }, { new: true }).lean<Doc>());
      },
    },
    applicants: {
      newId: () => String(new Types.ObjectId()),
      async list() {
        return (await Applicants.find().sort({ updatedAt: -1 }).lean<Doc[]>()).map((d) => toApplicant(d)!);
      },
      async byId(id) {
        return isObjectId(id) ? toApplicant(await Applicants.findById(id).lean<Doc>()) : undefined;
      },
      async insert(applicant) {
        const { id, ...rest } = applicant;
        await Applicants.collection.insertOne({ ...rest, _id: new Types.ObjectId(id) });
      },
      async replaceIfVersion(applicant, expectedVersion) {
        const { id, ...rest } = applicant;
        if (!isObjectId(id)) return false;
        const result = await Applicants.collection.replaceOne({ _id: new Types.ObjectId(id), version: expectedVersion }, rest);
        return result.matchedCount === 1;
      },
      async setSerialIfMissing(id, serial) {
        if (!isObjectId(id)) return false;
        const result = await Applicants.collection.updateOne({ _id: new Types.ObjectId(id), serial: { $exists: false } }, { $set: { serial } });
        return result.modifiedCount === 1;
      },
    },
  };
}
