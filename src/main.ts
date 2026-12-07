import { system } from "@minecraft/server";
import { registerCompanion } from "./companion/companion";
import { registerBuilder } from "./build/builder";

// Commands (in-game):  /scriptevent ai:summon   /scriptevent ai:build house
system.run(() => {
  registerCompanion();
  registerBuilder();
});
