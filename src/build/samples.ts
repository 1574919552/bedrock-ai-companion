import type { Blueprint } from "./blueprint";

const W = "minecraft:oak_planks", S = "minecraft:cobblestone", A = "minecraft:air";

export const SAMPLES: Record<string, Blueprint> = {
  house: {
    name: "house",
    ops: [
      { op: "fill", from: [0, 0, 0], to: [6, 0, 6], block: S },
      { op: "hollow_box", from: [0, 1, 0], to: [6, 4, 6], block: W },
      { op: "fill", from: [0, 5, 0], to: [6, 5, 6], block: "minecraft:oak_slab" },
      { op: "fill", from: [3, 2, 0], to: [3, 3, 0], block: A },
      { op: "set_block", at: [0, 3, 3], block: "minecraft:glass" },
      { op: "set_block", at: [6, 3, 3], block: "minecraft:glass" },
    ],
  },
  hut: {   // about 24 planks: small enough to test "empty bag -> gather -> build" quickly
    name: "hut",
    ops: [
      { op: "hollow_box", from: [0, 0, 0], to: [2, 2, 2], block: W },
      { op: "fill", from: [1, 0, 0], to: [1, 1, 0], block: A },
    ],
  },
  tower: {
    name: "tower",
    ops: [
      { op: "hollow_box", from: [0, 0, 0], to: [4, 12, 4], block: S },
      { op: "fill", from: [2, 1, 0], to: [2, 2, 0], block: A },
      { op: "fill", from: [0, 13, 0], to: [4, 13, 4], block: S },
    ],
  },
};
