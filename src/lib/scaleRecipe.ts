import type { InventoryItem, Product } from '../types';
export type RecipeRow = { inventoryItemId: string; quantity: number };
export type RecipeSuggestion = { rows: RecipeRow[]; issues: string[] };

export function recipeSizes(categoryName = '') {
  return /hot coffee/i.test(categoryName)
    ? { standard: '12oz', upsize: '16oz' }
    : { standard: '16oz', upsize: '22oz' };
}

const cupStyle = (name: string) => name.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\b(?:12|16|22)\s*oz\b/g, '').replace(/\s+/g, ' ').trim();
const isCup = (item: InventoryItem) => /\bcups?\b/i.test(item.name);
const hasSize = (item: InventoryItem, size: string) => item.name.toLowerCase().replace(/\s+/g, '').includes(size);
const isPackaging = (item: InventoryItem) => /packaging/i.test(item.category || '') || /\b(cups?|straws?|lids?|seals?)\b/i.test(item.name);
const validRows = (rows: RecipeRow[], inventory: InventoryItem[]) => rows.length > 0 &&
  new Set(rows.map(r => r.inventoryItemId)).size === rows.length &&
  rows.every(r => Number.isFinite(r.quantity) && r.quantity > 0 && inventory.some(i => i.id === r.inventoryItemId));

// Only valid, paired ingredient amounts teach proportions. Packaging-only,
// archived, food, and single-size products cannot become ingredient references.
export function isRecipeReference(product: Product, inventory: InventoryItem[]) {
  const base = product.recipes || [];
  const upsize = product.upsizeRecipes || [];
  if (product.isArchived || product.productType !== 'Drink' || !(Number(product.upsizePrice) > 0) ||
      !validRows(base, inventory) || !validRows(upsize, inventory)) return false;
  return base.some(r => !isPackaging(inventory.find(i => i.id === r.inventoryItemId)!) &&
    upsize.some(u => u.inventoryItemId === r.inventoryItemId));
}

export function suggestUpsizeRecipe(
  rows: RecipeRow[], inventory: InventoryItem[], references: Product[], categoryName: string,
  preferredProductId?: string
): RecipeSuggestion {
  const issues: string[] = [];
  const sizes = recipeSizes(categoryName);
  const fallbackRatio = parseInt(sizes.upsize) / parseInt(sizes.standard);
  const eligible = references.filter(p => isRecipeReference(p, inventory) && recipeSizes(p.categoryName).standard === sizes.standard);
  const result = rows.map(row => {
    const item = inventory.find(i => i.id === row.inventoryItemId);
    if (item && isPackaging(item)) {
      if (isCup(item)) {
        const matches = hasSize(item, sizes.standard) ? inventory.filter(candidate =>
          isCup(candidate) && hasSize(candidate, sizes.upsize) && cupStyle(candidate.name) === cupStyle(item.name)
        ) : [];
        if (matches.length !== 1) {
          issues.push('No unique ' + sizes.upsize + ' equivalent for ' + item.name + '. Add or select the correct cup.');
          return { inventoryItemId: '', quantity: row.quantity };
        }
        return { inventoryItemId: matches[0].id, quantity: row.quantity };
      }
      return { ...row };
    }
    const candidates = eligible.flatMap(product => {
      const base = product.recipes!.find(r => r.inventoryItemId === row.inventoryItemId);
      const up = product.upsizeRecipes!.find(r => r.inventoryItemId === row.inventoryItemId);
      return base && up ? [{ productId: product.id, categoryName: product.categoryName, base: base.quantity, ratio: up.quantity / base.quantity }] : [];
    });
    // Prefer this drink's saved proportions, then its category, then the same
    // ingredient in other drinks with the same serving sizes.
    const own = candidates.filter(c => c.productId === preferredProductId);
    const category = candidates.filter(c => c.categoryName === categoryName);
    const pool = own.length ? own : category.length ? category : candidates;
    let ratio = fallbackRatio;
    if (pool.length) {
      const distance = Math.min(...pool.map(c => Math.abs(c.base - row.quantity)));
      const nearest = pool.filter(c => Math.abs(Math.abs(c.base - row.quantity) - distance) < 0.000001);
      const counts = new Map<number, number>();
      for (const candidate of nearest) counts.set(candidate.ratio, (counts.get(candidate.ratio) || 0) + 1);
      // Resolve different references deterministically without asking for a selection.
      ratio = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    }
    return { ...row, quantity: Number.isFinite(row.quantity) && row.quantity > 0
      ? Math.max(0.001, Math.round(row.quantity * ratio * 1000) / 1000) : 0 };
  });
  return { rows: result, issues: [...new Set(issues)] };
}
