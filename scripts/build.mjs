// Bundle src/ -> packs/BP/scripts/main.js (Bedrock requires a single ES module entry).
import { build, context } from "esbuild";
const opts = {
  entryPoints: ["src/main.ts"],
  outfile: "packs/BP/scripts/main.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  sourcemap: true,
  // Provided by the game runtime, must NOT be bundled.
  external: ["@minecraft/server", "@minecraft/server-ui", "@minecraft/server-gametest", "@minecraft/server-net", "@minecraft/server-admin"],
};
if (process.argv.includes("--watch")) {
  const ctx = await context(opts);
  await ctx.watch();
  console.log("watching…");
} else {
  await build(opts);
  console.log("built packs/BP/scripts/main.js");
}
