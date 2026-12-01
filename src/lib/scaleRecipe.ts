import type { InventoryItem } from '../types';
export type RecipeRow = { inventoryItemId: string; quantity: number };

const cupStyle = (name: string) => name.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\b(?:16|22)\s*oz\b/g, '').replace(/\s+/g, ' ').trim();
export function scaleRecipe(rows: RecipeRow[], inventory: InventoryItem[]): RecipeRow[] {
  return rows.map(row => {
    const item = inventory.find(item => item.id === row.inventoryItemId);
    if (!item) return { ...row };
    const packaging = /packaging/i.test(item.category || '') || /\b(cup|cups|straw|straws|lid|lids|seal|seals)\b/i.test(item.name);
    if (packaging) {
      if (/\b16\s*oz\b/i.test(item.name) && /\bcup\b/i.test(item.name)) {
        const matches = inventory.filter(candidate => /\b22\s*oz\b/i.test(candidate.name) && cupStyle(candidate.name) === cupStyle(item.name));
        // Require a manual choice when there is no unique corresponding cup.
        return { inventoryItemId: matches.length === 1 ? matches[0].id : '', quantity: row.quantity };
      }
      return { ...row };
    }
    return { ...row, quantity: Math.round(row.quantity * 1.375 * 1000) / 1000 };
  });
}
