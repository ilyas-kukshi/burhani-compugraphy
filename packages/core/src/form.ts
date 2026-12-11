/**
 * @bc/core/form: application-form rendering. A separate entry because it pulls in pdf-lib;
 * apps load it only when a form is generated, keeping the first page load small.
 */
export * from "./features/gazette-name-change/form/render.js";
