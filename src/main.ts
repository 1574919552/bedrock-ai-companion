import { system, world } from "@minecraft/server";
import { entityOf, moveNear, registerCompanion, resumeAfterJob, sendTo } from "./companion/companion";
import { registerBuilder } from "./build/builder";
import { emote, say } from "./companion/interact";

// In-game (needs cheats): /scriptevent ai:<command>
//   summon | dismiss | follow | stay | status | debug [on|off] | build [house|tower|{json}] | cancel | undo
system.run(() => {
  registerCompanion();
  registerBuilder({
    onStart: (player, origin) => { sendTo(player, { x: origin.x + 1, y: origin.y, z: origin.z - 2 }); say(player, "buildStart"); },
    onStep: moveNear,
    onEnd: (player) => { resumeAfterJob(player); say(player, "buildEnd"); const e = entityOf(player); if (e) emote(e, "happy", 80); },
  });
  world.sendMessage(`§7[AI Companion] v0.5.0 build ${__BUILD__} loaded. Try /scriptevent ai:summon`);
});
