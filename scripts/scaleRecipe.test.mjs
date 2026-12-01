import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
const code = ts.transpileModule(fs.readFileSync('src/lib/scaleRecipe.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const exports = {};
new Function('exports', code)(exports);
const { scaleRecipe } = exports;
const inventory = [
  { id: 'tea', name: 'Assam Tea Base', category: 'Tea & Base' },
  { id: 'cream', name: 'Cream Cheese Walling' },
  { id: 'cup16', name: '16oz Cold Cup & Seal (Normal Size Cup)', category: 'Packaging & Cups' },
  { id: 'cup22', name: '22oz Cold Cup & Seal (Upsize Cup)', category: 'Packaging & Cups' },
  { id: 'hot22', name: '22oz Hot Paper Cup & Lid', category: 'Packaging & Cups' },
  { id: 'straw', name: 'Drinking Straw' }
];
const rows = [{inventoryItemId:'tea',quantity:150},{inventoryItemId:'cream',quantity:15},{inventoryItemId:'cup16',quantity:1},{inventoryItemId:'straw',quantity:1}];
const snapshot = JSON.stringify(rows);
assert.deepEqual(scaleRecipe(rows, inventory), [{inventoryItemId:'tea',quantity:206.25},{inventoryItemId:'cream',quantity:20.625},{inventoryItemId:'cup22',quantity:1},{inventoryItemId:'straw',quantity:1}]);
assert.equal(JSON.stringify(rows), snapshot);
assert.equal(scaleRecipe(rows,inventory.filter(i=>i.id!=='cup22'))[2].inventoryItemId,'');
assert.equal(scaleRecipe(rows,[...inventory,{...inventory[3],id:'duplicate'}])[2].inventoryItemId,'');
assert.deepEqual(scaleRecipe([],inventory),[]);
console.log('PASS: 37.5% scaling, precision, matching cup, unchanged straw, missing/ambiguous cups, no mutation.');
