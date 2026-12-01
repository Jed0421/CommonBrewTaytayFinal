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

// Only structurally complete, active, two-size drinks can teach suggestions.
// Recipe content still needs to be verified by the manager.
export function isRecipeReference(product: Product, inventory: InventoryItem[]) {
  const base = product.recipes || [];
  const upsize = product.upsizeRecipes || [];
  if (product.isArchived || product.productType !== 'Drink' || !(Number(product.upsizePrice) > 0) ||
      !validRows(base, inventory) || !validRows(upsize, inventory)) return false;
  const sizes = recipeSizes(product.categoryName);
  const baseCups = base.filter(r => isCup(inventory.find(i => i.id === r.inventoryItemId)!));
  const upCups = upsize.filter(r => isCup(inventory.find(i => i.id === r.inventoryItemId)!));
  if (baseCups.length !== 1 || upCups.length !== 1) return false;
  const baseCup = inventory.find(i => i.id === baseCups[0].inventoryItemId)!;
  const upCup = inventory.find(i => i.id === upCups[0].inventoryItemId)!;
  if (!hasSize(baseCup, sizes.standard) || !hasSize(upCup, sizes.upsize) || cupStyle(baseCup.name) !== cupStyle(upCup.name)) return false;
  if (!base.some(r => !isPackaging(inventory.find(i => i.id === r.inventoryItemId)!))) return false;
  // Do not use recipes with missing ingredients, changed packaging quantities,
  // or additional upsize-only ingredients as a row-by-row conversion reference.
  return base.length === upsize.length && base.every(r => {
    const item = inventory.find(i => i.id === r.inventoryItemId)!;
    const target = isCup(item) ? upCups[0] : upsize.find(u => u.inventoryItemId === r.inventoryItemId);
    return Boolean(target && (!isPackaging(item) || target.quantity === r.quantity));
  });
}

export function suggestUpsizeRecipe(
  rows: RecipeRow[], inventory: InventoryItem[], references: Product[], categoryName: string
): RecipeSuggestion {
  const issues: string[] = [];
  const sizes = recipeSizes(categoryName);
  const eligible = references.filter(p => p.categoryName === categoryName && isRecipeReference(p, inventory));
  const result = rows.map(row => {
    const item = inventory.find(i => i.id === row.inventoryItemId);
    if (!item) {
      issues.push('Choose an ingredient for each standard recipe row.');
      return { ...row, quantity: 0 };
    }
    if (isPackaging(item)) {
      if (isCup(item)) {
        const matches = hasSize(item, sizes.standard) ? inventory.filter(candidate =>
          isCup(candidate) && hasSize(candidate, sizes.upsize) && cupStyle(candidate.name) === cupStyle(item.name)
        ) : [];
        if (matches.length !== 1) {
          issues.push(item.name + ': choose the correct ' + sizes.upsize + ' cup manually.');
          return { inventoryItemId: '', quantity: row.quantity };
        }
        return { inventoryItemId: matches[0].id, quantity: row.quantity };
      }
      return { ...row };
    }
    // An exact standard quantity is required. Never extrapolate an unverified ratio.
    const targets = eligible.flatMap(product => {
      const base = product.recipes!.find(r => r.inventoryItemId === row.inventoryItemId);
      const up = product.upsizeRecipes!.find(r => r.inventoryItemId === row.inventoryItemId);
      return base && up && Math.abs(base.quantity - row.quantity) < 0.000001 ? [up.quantity] : [];
    });
    const distinct = [...new Set(targets)];
    if (distinct.length === 1) return { ...row, quantity: distinct[0] };
    issues.push(item.name + (distinct.length > 1
      ? ': saved recipes use different upsize amounts. Choose a reference drink or enter the amount manually.'
      : ': no matching saved measurement. Enter the upsize amount manually.'));
    return { ...row, quantity: 0 };
  });
  return { rows: result, issues: [...new Set(issues)] };
}
