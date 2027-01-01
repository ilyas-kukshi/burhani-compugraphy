import type {
  AddPersonRequest,
  ApiErrorBody,
  Applicant,
  ApplicantDetails,
  ApplicantSummary,
  Batch,
  ConfirmWarningRequest,
  DesktopCodeResponse,
  DgpsCheckRun,
  DocumentReport,
  MarkSignatureRequest,
  Person,
  PortalAccount,
  PortalAccountInput,
  PublicConfig,
  Session,
  SignInResponse,
  SubmissionEvent,
  RecordPaymentRequest,
  UpdatePersonRequest,
} from "@bc/contracts";
import type { DgpsAnswer } from "../ApiClient.js";
import {
  ApiConflictError,
  ApiForbiddenError,
  ApiNoAccessError,
  ApiNotFoundError,
  ApiSignInRequired,
  ApiUnavailableError,
  ApiValidationError,
  type ApiClient,
} from "../ApiClient.js";

/** The parts of fetch this client uses, typed here so the package needs no DOM or Node typings. */
export interface FetchResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  text(): Promise<string>;
}
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string; credentials?: "same-origin" | "include" | "omit" },
) => Promise<FetchResponse>;

export interface HttpApiClientOptions {
  /** "" (same site, the website) or the backend's address (desktop app, tests). */
  baseUrl?: string;
  fetch?: FetchLike;
  /** "cookie" (website): the browser keeps the sign-in. "token" (desktop app, tests): kept here, sent as a Bearer token. */
  auth?: "cookie" | "token";
  /** A token saved from before (desktop app). */
  token?: string;
  /** Called when the token changes, so the host can save or forget it. */
  onToken?: (token: string | undefined) => void;
  /** Called with true when a request is still running after `wakingAfterMs` (the free server waking up), then false. */
  onWaking?: (waking: boolean) => void;
  wakingAfterMs?: number;
}

type Timers = { setTimeout(cb: () => void, ms: number): unknown; clearTimeout(id: unknown): void };
const timers = globalThis as unknown as Timers;

const SERVER_PROBLEM = "Something went wrong on the server. Try again.";

/** The real backend over HTTP (spec 0003). Passes the same shared tests as MockApiClient. */
export class HttpApiClient implements ApiClient {
  private token: string | undefined;
  private readonly fetchFn: FetchLike;

  constructor(private readonly options: HttpApiClientOptions = {}) {
    this.token = options.token;
    this.fetchFn = options.fetch ?? ((globalThis as unknown as { fetch: FetchLike }).fetch.bind(globalThis) as FetchLike);
  }

  getPublicConfig() {
    return this.request<PublicConfig>("GET", "/api/public-config");
  }

  getSession() {
    return this.request<Session>("GET", "/api/session");
  }

  async signInWithGoogle(credential: string): Promise<Session> {
    const mode = this.options.auth === "token" ? "token" : "cookie";
    const response = await this.request<SignInResponse>("POST", "/api/auth/google", { credential, mode });
    if (response.token) this.setToken(response.token);
    return response.session;
  }

  async signOut(): Promise<void> {
    await this.request<void>("POST", "/api/auth/sign-out");
    this.setToken(undefined);
  }

  async createDesktopCode(challenge: string): Promise<string> {
    return (await this.request<DesktopCodeResponse>("POST", "/api/auth/desktop-code", { challenge })).code;
  }

  async exchangeDesktopCode(code: string, verifier: string): Promise<Session> {
    const response = await this.request<SignInResponse>("POST", "/api/auth/desktop-token", { code, verifier });
    if (response.token) this.setToken(response.token);
    return response.session;
  }

  listPeople() {
    return this.request<Person[]>("GET", "/api/people");
  }

  addPerson(request: AddPersonRequest) {
    return this.request<Person>("POST", "/api/people", request);
  }

  updatePerson(id: string, change: UpdatePersonRequest) {
    return this.request<Person>("PATCH", `/api/people/${encodeURIComponent(id)}`, change);
  }

  listApplicants(options?: { archived?: boolean }) {
    return this.request<ApplicantSummary[]>("GET", `/api/gazette-name-change/applicants${options?.archived ? "?archived=true" : ""}`);
  }

  listBatches() {
    return this.request<Batch[]>("GET", "/api/gazette-name-change/batches");
  }

  getApplicant(id: string) {
    return this.request<Applicant>("GET", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}`);
  }

  createApplicant(details: ApplicantDetails) {
    return this.request<Applicant>("POST", "/api/gazette-name-change/applicants", details);
  }

  updateApplicant(id: string, details: ApplicantDetails, version: number) {
    return this.request<Applicant>("PUT", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}`, { details, version });
  }

  markFormGenerated(id: string, fingerprint: string) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/form-generated`, { fingerprint });
  }

  reportDocuments(id: string, report: DocumentReport) {
    return this.request<Applicant>("PUT", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/documents`, report);
  }

  confirmWarning(id: string, confirmation: ConfirmWarningRequest) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/confirmations`, confirmation);
  }

  markSignature(id: string, mark: MarkSignatureRequest) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/signature-marks`, mark);
  }

  createBatch(applicantIds: string[]) {
    return this.request<Batch>("POST", "/api/gazette-name-change/batches", { applicantIds });
  }

  reportSubmission(id: string, event: SubmissionEvent) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/submission-events`, event);
  }

  changeApplication(id: string) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/change`);
  }

  cancelChange(id: string) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/cancel-change`);
  }

  fileAgain(id: string) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/file-again`);
  }

  reportDgpsAnswer(id: string, answer: DgpsAnswer) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/dgps`, answer);
  }

  async markGazettePages(ids: string[], made: boolean) {
    await this.request<void>("POST", "/api/gazette-name-change/gazette-pages", { ids, made });
  }

  async markApprovalPages(ids: string[], printed: boolean) {
    await this.request<void>("POST", "/api/gazette-name-change/approval-pages", { ids, printed });
  }

  saveDgpsCheck(run: DgpsCheckRun) {
    return this.request<DgpsCheckRun>("PUT", "/api/gazette-name-change/dgps-check", run);
  }

  lastDgpsCheck() {
    return this.request<DgpsCheckRun | null>("GET", "/api/gazette-name-change/dgps-check");
  }

  archiveApplicant(id: string, reason?: string) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/archive`, reason ? { reason } : {});
  }

  restoreApplicant(id: string) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/restore`);
  }

  recordPayment(id: string, payment: RecordPaymentRequest) {
    return this.request<Applicant>("POST", `/api/gazette-name-change/applicants/${encodeURIComponent(id)}/payment`, payment);
  }

  async getPortalAccount() {
    return (await this.request<PortalAccount | null>("GET", "/api/settings/portal-account")) ?? undefined;
  }

  savePortalAccount(input: PortalAccountInput) {
    return this.request<PortalAccount>("PUT", "/api/settings/portal-account", input);
  }

  /** Token mode: use a sign-in obtained elsewhere (the desktop app's browser sign-in). */
  useToken(token: string | undefined) {
    this.setToken(token);
  }

  private setToken(token: string | undefined) {
    if (this.options.auth !== "token") return;
    this.token = token;
    this.options.onToken?.(token);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (this.options.auth === "token" && this.token) headers.Authorization = `Bearer ${this.token}`;

    const { onWaking, wakingAfterMs = 5000 } = this.options;
    let waking = false;
    const timer = onWaking
      ? timers.setTimeout(() => {
          waking = true;
          onWaking(true);
        }, wakingAfterMs)
      : undefined;

    let response: FetchResponse;
    try {
      response = await this.fetchFn(`${this.options.baseUrl ?? ""}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        credentials: "same-origin",
      });
    } catch {
      throw new ApiUnavailableError();
    } finally {
      if (timer !== undefined) timers.clearTimeout(timer);
      if (waking) onWaking?.(false);
    }

    if (response.status === 204) return undefined as T;
    const text = await response.text();
    let parsed: unknown;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      // Not our JSON: a proxy or hosting error page.
      throw new ApiUnavailableError(response.status >= 500 ? SERVER_PROBLEM : undefined);
    }
    if (response.ok) return parsed as T;
    throw errorFrom(response.status, parsed as ApiErrorBody | undefined);
  }
}

function errorFrom(status: number, body: ApiErrorBody | undefined): Error {
  const error = body?.error;
  switch (error?.code) {
    case "unauthenticated":
      return new ApiSignInRequired(error.message);
    case "no_access":
      return new ApiNoAccessError(error.message);
    case "forbidden":
      return new ApiForbiddenError(error.message);
    case "not_found":
      return new ApiNotFoundError(error.message);
    case "invalid":
      return new ApiValidationError(error.fields ?? {}, error.message);
    case "conflict":
      return new ApiConflictError(error.message);
    default:
      return new ApiUnavailableError(status >= 500 ? SERVER_PROBLEM : undefined);
  }
}
