/** apply.sh (spec 0007): kept as text so the app can write it out next to the download. */
export const APPLY_SCRIPT = `#!/bin/bash
# Puts a downloaded update in place on Mac (spec 0007). Started by the app as it quits:
#   apply.sh <app pid> <current .app> <new .app> <log file> <open after: 1|0>
# Waits for the app to exit, moves the current app aside, moves the new one in, removes the
# "downloaded from the internet" mark, and opens it. If anything fails, the old app is put back.
PID="$1"; CURRENT="$2"; NEW="$3"; LOG="$4"; OPEN="\${5:-1}"
exec >>"$LOG" 2>&1
echo "$(date '+%F %T') update: $NEW -> $CURRENT"

reopen() { if [ "$OPEN" = "1" ] && command -v open >/dev/null; then open "$CURRENT"; fi; }

for _ in $(seq 1 240); do kill -0 "$PID" 2>/dev/null || break; sleep 0.25; done
if kill -0 "$PID" 2>/dev/null; then echo "the app is still running; not updating"; exit 1; fi

if [ ! -d "$NEW" ]; then echo "the new app isn't there; not updating"; reopen; exit 1; fi

BACKUP="$CURRENT.old-$$"
if ! mv "$CURRENT" "$BACKUP"; then echo "couldn't move the current app aside; not updating"; reopen; exit 1; fi
if ! mv "$NEW" "$CURRENT"; then
  echo "couldn't move the new app in; putting the old one back"
  rm -rf "$CURRENT"
  mv "$BACKUP" "$CURRENT"
  reopen
  exit 1
fi
if command -v xattr >/dev/null; then xattr -dr com.apple.quarantine "$CURRENT" 2>/dev/null || true; fi
rm -rf "$BACKUP"
echo "updated"
reopen
exit 0
`;
