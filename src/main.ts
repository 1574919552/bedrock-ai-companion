import { Player, system, world } from "@minecraft/server";
import { beginJob, previewPose, entityOf, moveNear, registerCompanion, resumeAfterJob, sendTo } from "./companion/companion";
import { registerBuilder, type BuildHooks } from "./build/builder";
import { groundY } from "./build/terrain";
import { registerFollowSelfTest } from "./selftest/follow";
import { registerBuildSelfTest } from "./selftest/build";
import { registerPlanSelfTest } from "./selftest/plan";
import { emote, say } from "./companion/interact";
import { registerProtect } from "./gather/protect";
import { registerSelfTest } from "./selftest/stairs";
import { registerMine } from "./mine/mine";
import { registerXraySelfTest } from "./selftest/xray";
import { registerGather, startGather, type GatherHooks } from "./gather/gather";

// In-game (needs cheats): /scriptevent ai:<command>
//   summon | dismiss | follow | stay | status | debug [on|off] | build [house|tower|{json}] | cancel | undo
system.run(() => {
  registerCompanion();
  const gatherHooks: GatherHooks = {
    walk: (p, stand, target, ground = true) => moveNear(p, stand, target, "", false, ground),
    start: (p) => { beginJob(p); say(p, "gatherStart"); },
    end: (p) => { resumeAfterJob(p); },
  };
  registerProtect();
  registerGather(gatherHooks);
  registerMine(gatherHooks);
  registerXraySelfTest(gatherHooks);
  registerSelfTest(gatherHooks);
  const buildHooks: BuildHooks = {
    gather: (p, plan, done) => startGather(p, plan, gatherHooks, done),
    onStart: (player, origin) => {
      const spot = { x: origin.x + 1, z: origin.z - 2 };   // beside the site; its own ground height (the site may be on a slope)
      sendTo(player, { x: spot.x, y: groundY(player.dimension, spot.x, spot.z, origin.y + 3) ?? origin.y, z: spot.z }); say(player, "buildStart");
    },
    onStep: (p, stand, target, holding, snap) => moveNear(p, stand, target, holding, snap, true),   // follow the ground between stand spots (slopes)
    onEnd: (player) => { resumeAfterJob(player); say(player, "buildEnd"); const e = entityOf(player); if (e) emote(e, "happy", 80); },
  };
  registerBuilder(buildHooks);
  registerBuildSelfTest(buildHooks);
  registerPlanSelfTest(buildHooks);
  registerFollowSelfTest();
  system.afterEvents.scriptEventReceive.subscribe((ev) => { if (ev.id === "ai:pose" && ev.sourceEntity instanceof Player) previewPose(ev.sourceEntity, ev.message.trim() === "fly"); });
  const banner = `§7[AI Companion] v${__VERSION__} (build ${__BUILD__})`;
  world.afterEvents.playerSpawn.subscribe((e) => { if (e.initialSpawn) system.runTimeout(() => { try { e.player.sendMessage(`${banner} loaded. Try /scriptevent ai:summon`); } catch { /* left already */ } }, 80); });
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    if (ev.id !== "ai:version" && ev.id !== "ai:summon") return;
    const p = ev.sourceEntity;
    if (p instanceof Player) system.runTimeout(() => p.sendMessage(banner), 5);
  });
});
