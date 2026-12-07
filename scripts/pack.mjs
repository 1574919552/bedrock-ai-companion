// Build + zip both packs into release/ai_companion.mcaddon (double-click to import on Windows).
import AdmZip from "adm-zip";
import { mkdirSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";

execSync("node scripts/build.mjs", { stdio: "inherit" });
const zip = new AdmZip();
const add = (dir, name) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) add(p, `${name}/${f}`);
    else if (!f.endsWith(".map")) zip.addLocalFile(p, name);
  }
};
// addLocalFile(path, zipFolder) puts files under that folder inside the zip
add("packs/BP", "ai_companion_BP");
add("packs/RP", "ai_companion_RP");
mkdirSync("release", { recursive: true });
zip.writeZip("release/ai_companion.mcaddon");
console.log("wrote release/ai_companion.mcaddon");
