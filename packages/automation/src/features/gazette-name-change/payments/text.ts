import type { PortalPage } from "../../../page.js";

/**
 * Finding buttons by their words, not their place: the payment site's layout changes between visits
 * (notes of 11 Dec 2026). `pattern` is matched against the visible text (or value) of links, buttons
 * and inputs; the first visible match is clicked. Pages may be loading meanwhile, so errors are retried.
 */
export async function clickText(page: PortalPage, pattern: RegExp, timeoutMs = 20_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const clicked = await page
      .evaluate<boolean>(
        `([source, flags]) => {
          const re = new RegExp(source, flags);
          const candidates = [...document.querySelectorAll("a, button, input[type=submit], input[type=button], [role=button], label")];
          const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
          const text = (el) => (el.tagName === "INPUT" ? el.value : el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim();
          const el = candidates.find((c) => visible(c) && re.test(text(c)));
          if (!el) return false;
          el.click();
          return true;
        }`,
        [pattern.source, pattern.flags],
      )
      .catch(() => false);
    if (clicked) return true;
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** Waits until some visible text on the page matches. */
export async function waitForText(page: PortalPage, pattern: RegExp, timeoutMs = 20_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const found = await page
      .evaluate<boolean>("([s, f]) => new RegExp(s, f).test(document.body ? document.body.innerText : '')", [pattern.source, pattern.flags])
      .catch(() => false);
    if (found) return true;
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 400));
  }
}

/** Waits until no visible button or link has these words any more (the page moved on). */
export async function waitForButtonGone(page: PortalPage, pattern: RegExp, timeoutMs = 20_000): Promise<boolean> {
  const until = Date.now() + timeoutMs;
  for (;;) {
    const present = await page
      .evaluate<boolean>(
        `([source, flags]) => {
          const re = new RegExp(source, flags);
          const visible = (el) => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
          const text = (el) => (el.tagName === "INPUT" ? el.value : el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim();
          return [...document.querySelectorAll("a, button, input[type=submit], input[type=button], [role=button]")].some((c) => visible(c) && re.test(text(c)));
        }`,
        [pattern.source, pattern.flags],
      )
      .catch(() => true);
    if (!present) return true;
    if (Date.now() > until) return false;
    await new Promise((r) => setTimeout(r, 400));
  }
}
