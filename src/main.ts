import { system, world } from "@minecraft/server";
import { registerCompanion, resumeAfterJob, sendTo } from "./companion/companion";
import { registerBuilder } from "./build/builder";

// In-game (needs cheats): /scriptevent ai:<command>
//   summon | dismiss | follow | stay | status | debug [on|off] | build [house|tower|{json}] | cancel | undo
system.run(() => {
  registerCompanion();
  registerBuilder((player, origin) => sendTo(player, { x: origin.x + 1, y: origin.y, z: origin.z - 2 }), resumeAfterJob);
  world.sendMessage(`§7[AI Companion] v0.1.2 build ${__BUILD__} loaded. Try /scriptevent ai:summon`);
});
