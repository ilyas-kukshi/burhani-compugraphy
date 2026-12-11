import type { ApplicantSummary, Batch, Stage } from "@bc/contracts";
import { ApiUnavailableError, type ApiClient } from "../ApiClient.js";
import { SAMPLE_APPLICANTS, SAMPLE_BATCHES } from "./sampleData.js";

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

/** In-memory stand-in for the backend. Returns copies so callers can't change its data. */
export class MockApiClient implements ApiClient {
  private applicants: ApplicantSummary[];
  private batches: Batch[];

  constructor(private readonly options: MockApiClientOptions = {}) {
    const empty = options.scenario === "empty";
    this.applicants = empty ? [] : clone(SAMPLE_APPLICANTS);
    this.batches = empty ? [] : clone(SAMPLE_BATCHES);
  }

  async listApplicants(): Promise<ApplicantSummary[]> {
    await this.respond();
    return clone(this.applicants);
  }

  async listBatches(): Promise<Batch[]> {
    await this.respond();
    return clone(this.batches).sort((a: Batch, b: Batch) => b.createdAt.localeCompare(a.createdAt));
  }

  approve(applicantId: string): Promise<ApplicantSummary> {
    return this.move(applicantId, "submitted", "approved");
  }

  unapprove(applicantId: string): Promise<ApplicantSummary> {
    return this.move(applicantId, "approved", "submitted");
  }

  private async move(applicantId: string, from: Stage, to: Stage): Promise<ApplicantSummary> {
    await this.respond();
    const index = this.applicants.findIndex((a) => a.id === applicantId);
    const current = this.applicants[index];
    if (!current) throw new Error(`No applicant with ID ${applicantId}.`);
    if (current.stage !== from) throw new Error(`Can't move an applicant from "${current.stage}" to "${to}".`);
    const updated: ApplicantSummary = { ...current, stage: to, updatedAt: new Date().toISOString() };
    this.applicants[index] = updated;
    return clone(updated);
  }

  private async respond(): Promise<void> {
    const { delayMs = 0, scenario } = this.options;
    if (delayMs > 0) await wait(delayMs);
    if (scenario === "unreachable") throw new ApiUnavailableError();
  }
}
