import { system, world } from "@minecraft/server";
import { entityOf, moveNear, registerCompanion, resumeAfterJob, sendTo } from "./companion/companion";
import { registerBuilder } from "./build/builder";
import { emote, say } from "./companion/interact";
import { registerProtect } from "./gather/protect";
import { registerGather, startGather, type GatherHooks } from "./gather/gather";

// In-game (needs cheats): /scriptevent ai:<command>
//   summon | dismiss | follow | stay | status | debug [on|off] | build [house|tower|{json}] | cancel | undo
system.run(() => {
  registerCompanion();
  const gatherHooks: GatherHooks = {
    walk: (p, stand, target) => moveNear(p, stand, target, "", false, true),
    start: (p) => { say(p, "gatherStart"); },
    end: (p) => { resumeAfterJob(p); },
  };
  registerProtect();
  registerGather(gatherHooks);
  registerBuilder({
    gather: (p, plan, done) => startGather(p, plan, gatherHooks, done),
    onStart: (player, origin) => { sendTo(player, { x: origin.x + 1, y: origin.y, z: origin.z - 2 }); say(player, "buildStart"); },
    onStep: moveNear,
    onEnd: (player) => { resumeAfterJob(player); say(player, "buildEnd"); const e = entityOf(player); if (e) emote(e, "happy", 80); },
  });
  world.sendMessage(`§7[AI Companion] v0.6.12 build ${__BUILD__} loaded. Try /scriptevent ai:summon`);
});
