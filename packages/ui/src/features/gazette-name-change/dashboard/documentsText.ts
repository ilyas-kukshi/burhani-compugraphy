const time = new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

/** "today 18:05", or "24 Dec, 18:05". */
export function checkedAtText(iso: string, now = new Date()): string {
  const at = new Date(iso);
  return at.toDateString() === now.toDateString() ? `today ${time.format(at)}` : `${day.format(at)}, ${time.format(at)}`;
}

/** The last part of a Mac or Windows path. */
export const folderName = (path: string): string => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
