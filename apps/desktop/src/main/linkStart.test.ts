import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, parse } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinkStart } from "./linkStart.js";

let root: string;
let file: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "bc-start-"));
  file = join(root, "data", "link-start.txt");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const folder = (...parts: string[]) => {
  const path = join(root, ...parts);
  mkdirSync(path, { recursive: true });
  return path;
};

describe("where the Link folder window starts (spec 0019)", () => {
  it("leaves it to the system before anything is linked", async () => {
    expect(await new LinkStart(file).get()).toBeUndefined();
  });

  it("starts in the folder above the last one picked, also after a restart", async () => {
    await new LinkStart(file).remember(folder("scanner", "applicant"));
    expect(await new LinkStart(file).get()).toBe(join(root, "scanner"));
  });

  it("follows the latest pick", async () => {
    const start = new LinkStart(file);
    await start.remember(folder("scanner", "one"));
    await start.remember(folder("other", "two"));
    expect(await start.get()).toBe(join(root, "other"));
  });

  it("goes up to a folder that still exists", async () => {
    const start = new LinkStart(file);
    await start.remember(folder("scanner", "2026", "applicant"));
    rmSync(join(root, "scanner"), { recursive: true });
    expect(await start.get()).toBe(root);
  });

  it("leaves it to the system when nothing on the way exists", async () => {
    mkdirSync(join(root, "data"));
    // A relative path with no existing part stands in for an unplugged drive.
    writeFileSync(file, join("no-such-drive", "scanner"));
    expect(parse(join("no-such-drive", "scanner")).root).toBe("");
    expect(await new LinkStart(file).get()).toBeUndefined();
  });

  it("doesn't stop linking when it can't save", async () => {
    writeFileSync(join(root, "data"), "a file where the folder should be");
    await expect(new LinkStart(file).remember(folder("scanner", "applicant"))).resolves.toBeUndefined();
  });
});
