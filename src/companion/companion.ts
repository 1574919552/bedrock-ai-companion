import { system, world, Player, Entity, EntityTypes } from "@minecraft/server";

const COMPANION_TYPE = "minecraft:villager_v2"; // placeholder; replace with custom entity "ai:companion"
const FOLLOW_DISTANCE = 6;
const TICK_INTERVAL = 20; // 1s

const companions = new Map<string, Entity>(); // playerId -> entity

export function registerCompanion() {
  system.afterEvents.scriptEventReceive.subscribe((ev) => {
    if (ev.id !== "ai:summon" || !(ev.sourceEntity instanceof Player)) return;
    const p = ev.sourceEntity;
    companions.get(p.id)?.remove();
    if (!EntityTypes.get(COMPANION_TYPE)) return p.sendMessage("§cunknown entity type");
    const e = p.dimension.spawnEntity(COMPANION_TYPE, p.location);
    e.nameTag = "Companion";
    companions.set(p.id, e);
    p.sendMessage("§aCompanion summoned");
  });

  // Simple follow loop: teleport when too far. TODO: replace with navigation/behavior-based follow.
  system.runInterval(() => {
    for (const p of world.getAllPlayers()) {
      const e = companions.get(p.id);
      if (!e?.isValid) continue;
      const d = Math.hypot(e.location.x - p.location.x, e.location.z - p.location.z);
      if (d > FOLLOW_DISTANCE * 3) e.tryTeleport(p.location, { dimension: p.dimension });
    }
  }, TICK_INTERVAL);
}
