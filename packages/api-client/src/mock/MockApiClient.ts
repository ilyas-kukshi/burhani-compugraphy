import type { Applicant, ApplicantDetails, ApplicantSummary, Batch, GazetteSettings } from "@bc/contracts";
import { checklistFor, formNoLongerMatches, isValid, normalizeDetails, stageAfterEdit, validateDetails } from "@bc/core";
import { ApiUnavailableError, ApiValidationError, type ApiClient } from "../ApiClient.js";
import { SAMPLE_APPLICANTS, SAMPLE_BATCHES } from "./sampleData.js";
import { SAMPLE_SETTINGS, sampleApplicant } from "./sampleDetails.js";

export interface MockApiClientOptions {
  /** "default" sample data, "empty" (no applicants), or "unreachable" (every call fails). */
  scenario?: "default" | "empty" | "unreachable";
  /** Simulated network delay per call, to show loading states. */
  delayMs?: number;
}

/** Deep copy for plain JSON data (platform-neutral: no DOM or Node typings needed). */
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** setTimeout exists in browsers and Node; typed here so this package needs neither's type definitions. */
const wait = (ms: number) =>
  new Promise<void>((resolve) =>
    (globalThis as unknown as { setTimeout: (cb: () => void, ms: number) => unknown }).setTimeout(resolve, ms),
  );

const summaryOf = ({ details: _details, formFingerprint: _fp, ...summary }: Applicant): ApplicantSummary => summary;

/**
 * In-memory stand-in for the backend. Returns copies so callers can't change its data.
 * Applies the same rules the backend will (from @bc/core): validation, stages, checklist.
 */
export class MockApiClient implements ApiClient {
  private readonly applicants: Applicant[];
  private readonly batches: Batch[];
  private nextId = 1;

  constructor(private readonly options: MockApiClientOptions = {}) {
    const empty = options.scenario === "empty";
    this.applicants = empty ? [] : clone(SAMPLE_APPLICANTS).map(sampleApplicant);
    this.batches = empty ? [] : clone(SAMPLE_BATCHES);
  }

  async listApplicants(): Promise<ApplicantSummary[]> {
    await this.respond();
    return clone(this.applicants.map(summaryOf));
  }

  async getApplicant(id: string): Promise<Applicant> {
    await this.respond();
    return clone(this.find(id));
  }

  async createApplicant(input: ApplicantDetails): Promise<Applicant> {
    await this.respond();
    const details = this.validated(input);
    const applicant: Applicant = {
      id: `ap-new-${this.nextId++}`,
      oldName: details.oldName,
      newName: details.newName,
      source: details.source,
      stage: "preparing",
      checklist: checklistFor(details, { linked: false, checked: 0, total: 0 }, false),
      updatedAt: new Date().toISOString(),
      details,
    };
    this.applicants.unshift(applicant);
    return clone(applicant);
  }

  async updateApplicant(id: string, input: ApplicantDetails): Promise<Applicant> {
    await this.respond();
    const current = this.find(id);
    const details = this.validated(input);
    const stage = stageAfterEdit(current, details);
    const formStillMatches = current.formFingerprint !== undefined && !formNoLongerMatches(current, details);
    const { needsFix: _needsFix, checklist: _checklist, ...rest } = current;
    const updated: Applicant = {
      ...rest,
      oldName: details.oldName,
      newName: details.newName,
      source: details.source,
      stage,
      ...(stage === "needs_fix" && current.needsFix ? { needsFix: current.needsFix } : {}),
      ...(stage === "preparing"
        ? { checklist: checklistFor(details, current.checklist?.documents ?? { linked: false, checked: 0, total: 0 }, formStillMatches) }
        : {}),
      details,
      updatedAt: new Date().toISOString(),
    };
    this.replace(updated);
    return clone(updated);
  }

  async markFormGenerated(id: string, fingerprint: string): Promise<Applicant> {
    await this.respond();
    const current = this.find(id);
    const updated: Applicant = {
      ...current,
      formFingerprint: fingerprint,
      ...(current.checklist ? { checklist: { ...current.checklist, formGenerated: true } } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.replace(updated);
    return clone(updated);
  }

  async getSettings(): Promise<GazetteSettings> {
    await this.respond();
    return clone(SAMPLE_SETTINGS);
  }

  private find(id: string): Applicant {
    const found = this.applicants.find((a) => a.id === id);
    if (!found) throw new Error(`No applicant with ID ${id}.`);
    return found;
  }

  private replace(applicant: Applicant) {
    this.applicants[this.applicants.findIndex((a) => a.id === applicant.id)] = applicant;
  }

  private validated(input: ApplicantDetails): ApplicantDetails {
    const check = validateDetails(input);
    if (!isValid(check)) throw new ApiValidationError(check.errors as Record<string, string>);
    return normalizeDetails(input);
  }

  async listBatches(): Promise<Batch[]> {
    await this.respond();
    return clone(this.batches).sort((a: Batch, b: Batch) => b.createdAt.localeCompare(a.createdAt));
  }

  private async respond(): Promise<void> {
    const { delayMs = 0, scenario } = this.options;
    if (delayMs > 0) await wait(delayMs);
    if (scenario === "unreachable") throw new ApiUnavailableError();
  }
}
