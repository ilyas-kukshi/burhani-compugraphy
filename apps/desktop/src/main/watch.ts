import { watch, type FSWatcher } from "node:fs";

/**
 * Calls `onChange` shortly after files in a folder are added, renamed, changed or removed (spec 0004:
 * "within a few seconds"), once per burst of changes. Also fires if the folder itself goes away.
 */
export function watchFolder(folder: string, onChange: () => void, { settleMs = 700 } = {}): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let watcher: FSWatcher | undefined;
  const fire = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(onChange, settleMs);
  };
  try {
    watcher = watch(folder, { persistent: false }, fire);
    watcher.on("error", fire);
  } catch {
    fire(); // already gone
  }
  return () => {
    if (timer) clearTimeout(timer);
    watcher?.close();
  };
}
