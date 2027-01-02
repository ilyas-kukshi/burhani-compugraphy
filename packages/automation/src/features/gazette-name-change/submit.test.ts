import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Browser, BrowserContext, Page } from "playwright-core";
import type { Applicant, PortalAccountInput, SubmissionEvent } from "@bc/contracts";
import { applySubmissionEvent } from "@bc/core";
import { FakePortal, MR, OPERATOR } from "../../test/fakePortal.js";
import { launchChrome, logInLikeTheOperator, playwrightPage } from "../../test/playwrightPage.js";
import type { PortalPage } from "../../page.js";
import { runBatch, type JournalEntry, type RunHooks } from "./run.js";
import { openSaved } from "./submit.js";
import { readAllLists } from "./readLists.js";
import { portalStatus } from "./session.js";

/**
 * Spec 0005 AC 4–12 against the fake portal, with real Chrome through Playwright. The same flow code
 * runs in the app on an Electron window.
 */
const account: PortalAccountInput = { username: OPERATOR.username, salutation: "MR", dateOfBirth: "15/08/1970", gender: "M", email: "juzar@example.com" };
const ilyas = { id: "u1", name: "Ilyas" };

const dir = mkdtempSync(join(tmpdir(), "bc-prepared-"));
const file = (name: string) => {
  const path = join(dir, name);
  writeFileSync(path, Buffer.alloc(2048, 7));
  return path;
};
const FILES = [
  { slot: "photo" as const, path: file("photo.jpg") },
  { slot: "photo_proof:aadhaar" as const, path: file("photo-proof.pdf") },
  { slot: "address_proof:electricity-bill" as const, path: file("address-proof.jpg") },
  { slot: "legal:affidavit" as const, path: file("affidavit.pdf") },
  { slot: "application_form" as const, path: file("form.pdf") },
];

function applicant(id: string, first: string, village = { id: "5501", name: "Airoli" }): Applicant {
  return {
    id,
    oldName: { first, last: "PATIL" },
    newName: { first, last: "SHAH" },
    source: "handwritten_form",
    stage: "ready_to_submit",
    details: {
      source: "handwritten_form",
      oldName: { first, middle: "SURESH", last: "PATIL" },
      newName: { first, last: "SHAH" },
      reason: "DUE TO MARRIAGE",
      address: "12 SHANTI NAGAR, THANE",
      pincode: "400601",
      formMobile: "",
      minor: false,
      location: { district: { id: "517", name: "Thane" }, taluka: { id: "4201", name: "Thane" }, village },
    },
    version: 2,
    createdAt: "2026-12-12T00:00:00.000Z",
    createdBy: ilyas,
    updatedAt: "2026-12-12T00:00:00.000Z",
    updatedBy: ilyas,
  };
}

/** A tiny server: the applicants and the events the runner reports, with the real rules from core. */
function server(applicants: Applicant[]) {
  const store = new Map(applicants.map((a) => [a.id, a]));
  const events: Array<[string, SubmissionEvent["type"]]> = [];
  return {
    store,
    events,
    get: (id: string) => store.get(id)!,
    async report(id: string, event: SubmissionEvent) {
      events.push([id, event.type]);
      const r = applySubmissionEvent(store.get(id)!, event, { by: ilyas, now: new Date().toISOString() });
      if (!r.ok) throw new Error(`${event.type}: ${r.message}`);
      store.set(id, r.applicant);
      return r.applicant;
    },
  };
}

let browser: Browser;
let context: BrowserContext;
let raw: Page;
let page: PortalPage;
let portal: FakePortal;

beforeAll(async () => {
  browser = await launchChrome();
}, 60_000);
afterAll(async () => {
  await browser?.close();
});
beforeEach(async () => {
  portal = new FakePortal();
  await portal.start();
  context = await browser.newContext();
  raw = await context.newPage();
  page = playwrightPage(raw);
});
afterEach(async () => {
  await context.close();
  await portal.stop();
});

function hooksFor(srv: ReturnType<typeof server>, over: Partial<RunHooks> = {}) {
  const journal: JournalEntry[] = [];
  const progress: string[] = [];
  const hooks: RunHooks = {
    async prepare(id) {
      const a = srv.get(id);
      return a.stage === "ready_to_submit" || a.stage === "needs_fix" ? { ok: true, applicant: a, files: FILES, account } : { ok: false, note: "Not ready to submit." };
    },
    report: (id, e) => srv.report(id, e),
    progress: (p) => { progress.push(`${p.index}/${p.total} ${p.step}${p.paused ? " paused" : ""}`); if (process.env.BC_TIMING) console.log(Date.now() % 100000, p.step); },
    journal: (e) => journal.push(e),
    waitForLogin: async () => {
      throw new Error("not expected to wait for login");
    },
    stopRequested: () => false,
    ...over,
  };
  return { hooks, journal, progress };
}

const run = (srv: ReturnType<typeof server>, ids: string[], hooks: RunHooks) => runBatch(page, { batchId: "b1", applicantIds: ids, urls: portal.urls, username: OPERATOR.username }, hooks);

describe("portal status (AC 4, 5)", () => {
  it("is logged out until the operator logs in, then ready without clicking through menus", async () => {
    expect(await portalStatus(page, portal.urls)).toBe("logged_out");
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    expect(await portalStatus(page, portal.urls)).toBe("ready");
    expect(await page.url()).toContain(`${portal.urls.gazette}/Name/ChangeInName`);
  }, 30_000);

  it("asks the operator to open the service when the hand-off can't be done for them", async () => {
    portal.failures.add("call_service");
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    expect(await portalStatus(page, portal.urls)).toBe("needs_service");
  }, 30_000);

  it("notices when the login ends", async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    expect(await portalStatus(page, portal.urls)).toBe("ready");
    portal.endLogin();
    expect(await portalStatus(page, portal.urls)).toBe("logged_out");
  }, 30_000);

  it("says when the portal can't be reached", async () => {
    expect(await portalStatus(page, { aapleSarkar: "http://127.0.0.1:9", gazette: "http://localhost:9" })).toBe("unreachable");
  }, 30_000);
});

describe("submitting (AC 6, 7)", () => {
  beforeEach(async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
  });

  it("fills every field, uploads every file to its slot, saves the IDs and ends on the summary", async () => {
    const srv = server([applicant("a1", "ANITA"), applicant("a2", "BHAVNA"), applicant("a3", "CHITRA")]);
    const { hooks, progress } = hooksFor(srv);
    const result = await run(srv, ["a1", "a2", "a3"], hooks);
    expect(result).toMatchObject({ submitted: ["a1", "a2", "a3"], failed: [], stopped: false });
    expect(portal.applications.size).toBe(3);
    for (const id of ["a1", "a2", "a3"]) {
      const a = srv.get(id);
      expect(a).toMatchObject({ stage: "submitted", batchId: "b1", portal: { districtId: "517", serviceId: "2239" } });
      const onPortal = portal.applications.get(a.applicationId!)!;
      expect(onPortal.saves).toBe(1);
      expect(onPortal.fields).toMatchObject({
        OpenCategory: "true",
        ddSalutation: MR,
        Gender: "M",
        DOB: "15/08/1970",
        EmailID: "juzar@example.com",
        Address: "12 SHANTI NAGAR, THANE",
        PinCode: "400601",
        DistrictId: "517",
        TalukaId: "4201",
        VillageId: "5501",
        FrmFirstName: a.details.oldName.first,
        FrmMiddleName: "SURESH",
        FrmLastName: "PATIL",
        ToFrtName: a.details.newName.first,
        ToMiddleName: "",
        ToLastName: "SHAH",
        Reasion: "DUE TO MARRIAGE",
      });
      expect(onPortal.fields).not.toHaveProperty("Mobile");
      expect(onPortal.fields).not.toHaveProperty("FullName");
      expect(Object.keys(onPortal.files).sort()).toEqual(["Photoupload", "file_10_2622", "file_1_2756", "file_2_1587", "file_9_1611"]);
      expect(onPortal.files.file_9_1611!.name).toBe("affidavit.pdf");
    }
    expect(progress).toContain("2/3 upload");
  }, 120_000);

  // Spec 0026
  it("uploads several photo proofs and address proofs, each to its own place", async () => {
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks } = hooksFor(srv);
    const files = [
      ...FILES,
      { slot: "photo_proof:passport" as const, path: file("passport.jpg") },
      { slot: "photo_proof:driving-licence" as const, path: file("dl.jpg") },
      { slot: "address_proof:aadhaar" as const, path: file("adhr.jpg") },
    ];
    const several: RunHooks = { ...hooks, prepare: async (id) => {
      const p = await hooks.prepare(id);
      return p.ok ? { ...p, files } : p;
    } };
    expect(await run(srv, ["a1"], several)).toMatchObject({ submitted: ["a1"], failed: [] });
    const onPortal = portal.applications.get(srv.get("a1").applicationId!)!;
    expect(Object.fromEntries(Object.entries(onPortal.files).map(([k, f]) => [k, f.name]))).toMatchObject({
      file_1_2756: "photo-proof.pdf",
      file_1_2612: "passport.jpg",
      file_1_2606: "dl.jpg",
      file_2_1587: "address-proof.jpg",
      file_2_2614: "adhr.jpg",
    });
    expect(Object.keys(onPortal.files)).toHaveLength(8);
  }, 120_000);

  it("sends an applicant whose village left the portal's list to Needs fix; the others are submitted", async () => {
    portal.removedVillages.add("5501");
    const srv = server([applicant("a1", "ANITA"), applicant("a2", "BHAVNA", { id: "5500", name: "GHANSOLI" })]);
    const lists: string[] = [];
    const { hooks } = hooksFor(srv, { liveList: (level, parent, options) => lists.push(`${level}:${parent ?? "-"}:${options.map((o) => o.name).join(",")}`) });
    const result = await run(srv, ["a1", "a2"], hooks);
    expect(result).toMatchObject({ submitted: ["a2"], failed: ["a1"] });
    expect(srv.get("a1")).toMatchObject({ stage: "needs_fix", needsFix: { action: "choose_village", reason: "Village 'Airoli' is no longer in the portal's list for Thane." } });
    expect(srv.get("a1").applicationId).toBeUndefined();
    expect(portal.applications.size).toBe(1);
    expect(lists).toContain("village:4201:Ghansoli");
  }, 60_000);
});

describe("when something goes wrong (AC 8)", () => {
  beforeEach(async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
  });

  it("a form the portal refuses goes to Needs fix with the portal's message", async () => {
    portal.failures.add("reject_email");
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks } = hooksFor(srv);
    await run(srv, ["a1"], hooks);
    expect(srv.get("a1")).toMatchObject({ stage: "needs_fix", needsFix: { action: "edit_details", reason: "The portal didn't accept the form: Please enter valid Email Id." } });
    expect(portal.applications.size).toBe(0);
  }, 60_000);

  it("a form that doesn't load: Retry starts again, nothing was created", async () => {
    portal.failures.add("form");
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks, journal } = hooksFor(srv);
    await run(srv, ["a1"], hooks);
    expect(srv.get("a1")).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation", reason: "Portal filling stopped: the form didn't load" } });
    expect(journal.find((j) => j.step === "failed")?.screenshot?.length).toBeGreaterThan(100);
    portal.failures.delete("form");
    await run(srv, ["a1"], hooks);
    expect(srv.get("a1").stage).toBe("submitted");
    expect(portal.applications.size).toBe(1);
  }, 60_000);

  it("a failure after the ID was saved: Retry reopens that same application", async () => {
    portal.failures.add("upload_submit");
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks } = hooksFor(srv);
    await run(srv, ["a1"], hooks);
    const failed = srv.get("a1");
    expect(failed).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation" } });
    expect(failed.needsFix!.reason, failed.needsFix!.reason).toBe(`Created as ${failed.applicationId}, but documents weren't uploaded`);
    portal.failures.delete("upload_submit");
    await run(srv, ["a1"], hooks);
    expect(srv.get("a1")).toMatchObject({ stage: "submitted", applicationId: failed.applicationId });
    expect(portal.applications.size).toBe(1);
    expect(Object.keys(portal.applications.get(failed.applicationId!)!.files)).toHaveLength(5);
  }, 60_000);

  it("a summary that doesn't load after uploading: Retry reopens it, finds the documents and finishes", async () => {
    portal.failures.add("summary");
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks } = hooksFor(srv);
    await run(srv, ["a1"], hooks);
    const failed = srv.get("a1");
    expect(failed.needsFix!.reason).toBe(`Created as ${failed.applicationId}, but the payment summary didn't show it`);
    portal.failures.delete("summary");
    await run(srv, ["a1"], hooks);
    expect(srv.get("a1").stage).toBe("submitted");
    expect(portal.applications.size).toBe(1);
  }, 60_000);

  it("a summary showing another application's ID is never taken as submitted", async () => {
    portal.failures.add("summary_other_application");
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks } = hooksFor(srv);
    await run(srv, ["a1"], hooks);
    const failed = srv.get("a1");
    expect(failed).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation" } });
    expect(failed.needsFix!.reason).toBe(`Created as ${failed.applicationId}, but the payment summary didn't show it`);
  }, 60_000);

  it("no ID after the creating click: asks the operator, and never retries by itself", async () => {
    portal.failures.add("no_id");
    const srv = server([applicant("a1", "ANITA")]);
    const { hooks } = hooksFor(srv);
    await run(srv, ["a1"], hooks);
    expect(srv.get("a1")).toMatchObject({ stage: "needs_fix", needsFix: { action: "check_portal" } });
    portal.failures.delete("no_id");
    const again = await run(srv, ["a1"], hooks);
    expect(again.submitted).toEqual([]);
    expect(portal.applications.size).toBe(1);
    expect(srv.events.filter(([, t]) => t === "creating")).toHaveLength(1);
  }, 60_000);
});

describe("pausing, stopping and restarting (AC 9, 10)", () => {
  beforeEach(async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
  });

  it("pauses when the login ends and carries on from the same applicant after logging in", async () => {
    const srv = server([applicant("a1", "ANITA"), applicant("a2", "BHAVNA")]);
    let paused = 0;
    const { hooks, progress } = hooksFor(srv, {
      async prepare(id) {
        if (id === "a2" && paused === 0) portal.endLogin();
        const a = srv.get(id);
        return { ok: true, applicant: a, files: FILES, account };
      },
      async waitForLogin() {
        paused++;
        await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
      },
    });
    const result = await run(srv, ["a1", "a2"], hooks);
    expect(paused).toBe(1);
    expect(progress.some((p) => p.endsWith("paused"))).toBe(true);
    expect(result.submitted).toEqual(["a1", "a2"]);
    expect(portal.applications.size).toBe(2);
  }, 90_000);

  it("Stop finishes the applicant in progress safely and leaves the rest ready, outside the batch", async () => {
    const srv = server([applicant("a1", "ANITA"), applicant("a2", "BHAVNA"), applicant("a3", "CHITRA")]);
    let stop = false;
    const { hooks } = hooksFor(srv, {
      stopRequested: () => stop,
      report: async (id, e) => {
        // Stop pressed right after the creating click: the ID is still read and saved.
        if (id === "a2" && e.type === "creating") stop = true;
        return srv.report(id, e);
      },
    });
    const result = await run(srv, ["a1", "a2", "a3"], hooks);
    expect(result.submitted).toEqual(["a1"]);
    const a2 = srv.get("a2");
    expect(a2.applicationId).toBeTruthy();
    expect(a2).toMatchObject({ stage: "needs_fix", needsFix: { action: "retry_automation" } });
    expect(srv.get("a3")).toMatchObject({ stage: "ready_to_submit" });
    expect(srv.get("a3").batchId).toBeUndefined();
    expect(result.notStarted).toEqual(["a3"]);
    expect(portal.applications.size).toBe(2);
  }, 90_000);

  it("Stop before the creating click takes the applicant out of the batch, nothing created", async () => {
    const srv = server([applicant("a1", "ANITA")]);
    let stop = false;
    const { hooks } = hooksFor(srv, {
      stopRequested: () => stop,
      progress: (p) => {
        if (p.step === "preview") stop = true;
      },
    });
    const result = await run(srv, ["a1"], hooks);
    expect(result.notStarted).toEqual(["a1"]);
    expect(srv.get("a1")).toMatchObject({ stage: "ready_to_submit" });
    expect(srv.get("a1").batchId).toBeUndefined();
    expect(portal.applications.size).toBe(0);
  }, 60_000);

  it("after a restart, an applicant with a saved ID continues by it", async () => {
    const srv = server([applicant("a1", "ANITA")]);
    let crash = true;
    const { hooks } = hooksFor(srv, {
      report: async (id, e) => {
        const saved = await srv.report(id, e);
        if (e.type === "created" && crash) {
          crash = false;
          throw new Error("app closed");
        }
        return saved;
      },
    });
    await run(srv, ["a1"], hooks).catch(() => undefined);
    const restarted = await run(srv, ["a1"], hooksFor(srv).hooks);
    expect(restarted.submitted).toEqual(["a1"]);
    expect(portal.applications.size).toBe(1);
  }, 60_000);
});

describe("files changed since the check (AC 11)", () => {
  it("skips an applicant that went back to Preparing", async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    const srv = server([{ ...applicant("a1", "ANITA"), stage: "preparing" }]);
    const { hooks, journal } = hooksFor(srv);
    const result = await run(srv, ["a1"], hooks);
    expect(result.skipped).toEqual(["a1"]);
    expect(journal.at(-1)).toMatchObject({ step: "skipped", note: "Not ready to submit." });
    expect(portal.applications.size).toBe(0);
  }, 30_000);
});

describe("Open on portal (AC 12)", () => {
  it("reopens a saved application by its ID, pre-filled", async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    const srv = server([applicant("a1", "ANITA")]);
    await run(srv, ["a1"], hooksFor(srv).hooks);
    const { applicationId, portal: saved } = srv.get("a1");
    await page.goto(`${portal.urls.aapleSarkar}/en`);
    expect(await openSaved(page, portal.urls, { username: OPERATOR.username, applicationId: applicationId!, districtId: saved!.districtId })).toBe(true);
    expect(await raw.inputValue("#ToFrtName")).toBe("ANITA");
  }, 60_000);
});

describe("Refresh lists", () => {
  it("reads every district, taluka and village from the portal", async () => {
    await logInLikeTheOperator(raw, portal.urls.aapleSarkar, OPERATOR);
    expect(await portalStatus(page, portal.urls)).toBe("ready");
    const lists: string[] = [];
    await readAllLists(page, portal.urls, (level, parent, options) => lists.push(`${level}:${parent ?? "-"}:${options.map((o) => o.name).join(",")}`));
    expect(lists).toEqual([
      "district:-:Thane,Pune",
      "taluka:517:Thane,Kalyan",
      "village:4201:Ghansoli,Airoli",
      "village:4202:Titwala",
      "taluka:518:Haveli",
      "village:4301:Wagholi",
    ]);
  }, 60_000);
});
