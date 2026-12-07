import { EntityComponentTypes, GameMode, ItemStack, Player } from "@minecraft/server";

export const isCreative = (p: Player) => p.getGameMode() === GameMode.Creative;

/** Total of each item id in the player's inventory. */
export function countItems(p: Player): Map<string, number> {
  const have = new Map<string, number>();
  const c = p.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!c) return have;
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (it) have.set(it.typeId, (have.get(it.typeId) ?? 0) + it.amount);
  }
  return have;
}

/** Remove one item of the given id from the inventory. False if none left. */
export function takeOne(p: Player, id: string): boolean {
  const c = p.getComponent(EntityComponentTypes.Inventory)?.container;
  if (!c) return false;
  for (let i = 0; i < c.size; i++) {
    const it = c.getItem(i);
    if (it?.typeId !== id) continue;
    if (it.amount <= 1) c.setItem(i, undefined);
    else { const rest = new ItemStack(id, it.amount - 1); c.setItem(i, rest); }
    return true;
  }
  return false;
}
