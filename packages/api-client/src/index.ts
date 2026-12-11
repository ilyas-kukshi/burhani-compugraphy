/**
 * @bc/api-client: how the website and desktop app talk to the backend.
 * Depends only on @bc/contracts, so it can move with the clients or the backend if the repo is split.
 */
export * from "./ApiClient.js";
export { MockApiClient, type MockApiClientOptions } from "./mock/MockApiClient.js";
