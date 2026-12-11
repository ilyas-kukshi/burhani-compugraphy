/**
 * @bc/api-client: how the website and desktop app talk to the backend.
 * Depends only on @bc/contracts, so it can move with the clients or the backend if the repo is split.
 */
export * from "./ApiClient.js";
export { MockApiClient, MockBackend, type MockApiClientOptions, type MockBackendOptions } from "./mock/MockApiClient.js";
export { SAMPLE_OWNER_EMAIL } from "./mock/samplePeople.js";
