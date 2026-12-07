// Copy packs to a Bedrock dev folder. Usage: COM_MOJANG=/path/to/com.mojang npm run deploy:dev
import { cpSync, existsSync } from "node:fs";
import { join } from "node:path";
const dest = process.env.COM_MOJANG;
if (!dest || !existsSync(dest)) {
  console.error("Set COM_MOJANG to your com.mojang folder e.g. %appdata%\\Minecraft Bedrock\\Users\\Shared\\games\\com.mojang (GDK, 1.21.120+).");
  process.exit(1);
}
cpSync("packs/BP", join(dest, "development_behavior_packs", "ai_companion_BP"), { recursive: true });
cpSync("packs/RP", join(dest, "development_resource_packs", "ai_companion_RP"), { recursive: true });
console.log("deployed to", dest);
