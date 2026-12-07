import { system, world } from "@minecraft/server";
import { registerCompanion, sendTo } from "./companion/companion";
import { registerBuilder } from "./build/builder";

// In-game (needs cheats): /scriptevent ai:<command>
//   summon | dismiss | follow | stay | build [house|tower|{json}] | cancel | undo
system.run(() => {
  registerCompanion();
  registerBuilder((player, origin) => sendTo(player, { x: origin.x + 1, y: origin.y, z: origin.z - 2 }));
  world.sendMessage("§7[AI Companion] loaded. Try /scriptevent ai:summon");
});
