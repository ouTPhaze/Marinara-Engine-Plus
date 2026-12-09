// Marinara Engine Plus: exit 0 when the built app matches the checked-out code, 1 when it needs a rebuild.
// Reads git's files directly instead of running git, because start.bat's own git-based check never fires here.
import { readFileSync } from "node:fs";

function headCommit() {
  let head = readFileSync(".git/HEAD", "utf8").trim();
  if (!head.startsWith("ref: ")) return head;
  const ref = head.slice(5);
  try {
    return readFileSync(`.git/${ref}`, "utf8").trim();
  } catch {
    const line = readFileSync(".git/packed-refs", "utf8")
      .split(/\r?\n/)
      .find((l) => l.endsWith(` ${ref}`));
    return line ? line.split(" ")[0] : "";
  }
}

let built = "";
try {
  built = JSON.parse(readFileSync("packages/server/dist/config/build-meta.json", "utf8")).commit || "";
} catch {}

let head = "";
try {
  head = headCommit();
} catch {}

const upToDate = Boolean(head && built && head.startsWith(built));
console.log(upToDate ? ` [OK] Build matches the code (${built}).` : ` [..] Code changed since the last build (built ${built || "none"}, now ${head.slice(0, 12) || "unknown"}).`);
process.exit(upToDate ? 0 : 1);
