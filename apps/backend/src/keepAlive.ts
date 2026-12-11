/**
 * Keeps the free Render service awake (it sleeps after 15 idle minutes): every 12 minutes, call our own
 * public health address, as FootieVerse does (spec 0003).
 */
export const KEEP_ALIVE_MS = 12 * 60 * 1000;

export function startKeepAlive(publicUrl: string, { fetchFn = fetch, every = KEEP_ALIVE_MS, log = console } = {}) {
  const url = `${publicUrl}/api/health`;
  const timer = setInterval(() => {
    fetchFn(url).then(
      (r) => log.info(`Keep-alive: ${r.status}`),
      (e: unknown) => log.warn(`Keep-alive failed: ${String(e)}`),
    );
  }, every);
  timer.unref();
  return () => clearInterval(timer);
}
