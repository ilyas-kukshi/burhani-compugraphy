/**
 * The few things the portal flows need from a browser tab. The desktop app implements this on an
 * Electron window (Chromium's control channel); the tests implement it with Playwright. Nothing here
 * knows which, so the same flow code runs in both.
 */
export interface PortalPage {
  /** Opens a URL and waits for the page to load. */
  goto(url: string, timeoutMs?: number): Promise<void>;
  /** The current address. */
  url(): Promise<string>;
  /**
   * Runs a function in the page and returns its JSON result. `fn` is source text of a function taking
   * one argument, e.g. "(args) => document.title".
   */
  evaluate<T>(fn: string, arg?: unknown): Promise<T>;
  /** Clicks the first element matching `selector`. With `navigation`, waits for the next page to load. */
  click(selector: string, options?: { navigation?: boolean; timeoutMs?: number }): Promise<void>;
  /** Puts files on a file input directly (no file picker). */
  setFiles(selector: string, paths: string[]): Promise<void>;
  /** Alert and confirm boxes seen since the last call. Every box is answered OK. */
  takeDialogs(): Dialog[];
  /** PNG of what the window shows. */
  screenshot(): Promise<Uint8Array>;
  /** The current page as a PDF (for a receipt the portal shows as a page). */
  savePdf?(): Promise<Uint8Array>;
}

export interface Dialog {
  kind: "alert" | "confirm" | "prompt" | "beforeunload";
  message: string;
}

export interface Option {
  value: string;
  text: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits until `selector` exists; false after the timeout. */
export async function waitFor(page: PortalPage, selector: string, timeoutMs = 15_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    if (await exists(page, selector)) return true;
    if (Date.now() > until) return false;
    await sleep(200);
  }
}

export const exists = (page: PortalPage, selector: string) => page.evaluate<boolean>("(s) => document.querySelector(s) !== null", selector);

/** Sets a field's value as typing would, firing the page's own input/change handlers. Works on read-only fields too. */
export const fill = (page: PortalPage, selector: string, value: string) =>
  page.evaluate<void>(
    `([s, v]) => {
      const el = document.querySelector(s);
      if (!el) throw new Error("No field " + s);
      el.value = v;
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true }));
    }`,
    [selector, value],
  );

/** Chooses an option by value and fires the page's change handler. */
export const choose = (page: PortalPage, selector: string, value: string) =>
  page.evaluate<void>(
    `([s, v]) => {
      const el = document.querySelector(s);
      if (!el) throw new Error("No list " + s);
      if (![...el.options].some((o) => o.value === v)) throw new Error("No option " + v + " in " + s);
      el.value = v;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }`,
    [selector, value],
  );

/** Ticks or unticks a checkbox through a click, so the page's handlers run. */
export const tick = (page: PortalPage, selector: string, on = true) =>
  page.evaluate<void>(
    `([s, on]) => {
      const el = document.querySelector(s);
      if (!el) throw new Error("No checkbox " + s);
      if (el.checked !== on) el.click();
    }`,
    [selector, on],
  );

/** A list's options, without the "Select One" placeholder. */
export const optionsOf = (page: PortalPage, selector: string) =>
  page.evaluate<Option[]>(
    `(s) => [...(document.querySelector(s)?.options ?? [])]
      .map((o) => ({ value: o.value, text: o.text.trim() }))
      .filter((o) => o.value !== "" && o.value !== "0" && !/^-*\\s*select/i.test(o.text))`,
    selector,
  );

export const valueOf = (page: PortalPage, selector: string) => page.evaluate<string | null>("(s) => document.querySelector(s)?.value ?? null", selector);

/** The page's visible text. */
export const pageText = (page: PortalPage) => page.evaluate<string>("() => document.body ? document.body.innerText : ''");

/** Waits until a list has options (a cascading list loading), or the timeout. */
export async function waitForOptions(page: PortalPage, selector: string, timeoutMs = 20_000): Promise<Option[]> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const options = await optionsOf(page, selector);
    if (options.length > 0 || Date.now() > until) return options;
    await sleep(250);
  }
}
