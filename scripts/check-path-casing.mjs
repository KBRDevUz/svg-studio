import { execFileSync } from "node:child_process";
const seen = new Map();
for (const path of execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0")
  .filter(Boolean)) {
  const segments = path.split("/");
  for (let i = 1; i <= segments.length; i++) {
    const name = segments.slice(0, i).join("/");
    const key = name.normalize("NFC").toLowerCase();
    const old = seen.get(key);
    if (old && old !== name)
      throw Error(`Case-insensitive checkout collision: ${old} / ${name}`);
    seen.set(key, name);
  }
}
console.log("Repository paths are case-insensitive-safe.");
