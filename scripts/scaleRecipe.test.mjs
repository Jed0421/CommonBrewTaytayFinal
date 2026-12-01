import fs from 'node:fs';
import ts from 'typescript';
import assert from 'node:assert/strict';
const code = ts.transpileModule(fs.readFileSync('src/lib/scaleRecipe.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const exports = {};
new Function('exports', code)(exports);
const { suggestUpsizeRecipe, isRecipeReference, recipeSizes } = exports;
const inventory = [
  {id:'tea', name:'Assam Tea Base'}, {id:'creamer', name:'Non-Dairy Creamer'},
  {id:'syrup', name:'Brown Sugar Syrup'}, {id:'sugar', name:'Sugar Syrup / Sweetener'},
  {id:'cream', name:'Cream Cheese Walling'}, {id:'pearls', name:'Tapioca Pearls'},
  {id:'matcha', name:'Matcha Powder'}, {id:'espresso', name:'Espresso Shot Base'},
  {id:'new', name:'New Ingredient'},
  {id:'cup16', name:'16oz Cold Cup & Seal (Normal Size Cup)', category:'Packaging & Cups'},
  {id:'cup22', name:'22oz Cold Cup & Seal (Upsize Cup)', category:'Packaging & Cups'},
  {id:'hot12', name:'12oz Hot Paper Cup & Lid (Normal Size Cup)', category:'Packaging & Cups'},
  {id:'hot16', name:'16oz Hot Paper Cup & Lid (Upsize)', category:'Packaging & Cups'},
  {id:'straw', name:'Drinking Straw'}
];
const row = (inventoryItemId,quantity) => ({inventoryItemId,quantity});
const milk = {
  id:'milk', name:'Brown Sugar Milktea', categoryName:'Milktea Series', productType:'Drink', upsizePrice:90,
  recipes:[row('tea',150),row('creamer',20),row('syrup',20),row('sugar',1),row('cream',15),row('pearls',1),row('cup16',1),row('straw',1)],
  upsizeRecipes:[row('tea',200),row('creamer',25),row('syrup',25),row('sugar',2),row('cream',20),row('pearls',1.5),row('cup22',1),row('straw',1)]
};
const snapshot=JSON.stringify(milk);
assert.ok(isRecipeReference(milk,inventory));
assert.deepEqual(suggestUpsizeRecipe(milk.recipes,inventory,[milk],milk.categoryName),{rows:milk.upsizeRecipes,issues:[]});
assert.equal(JSON.stringify(milk),snapshot);
const conflict={...milk,id:'conflict',upsizeRecipes:milk.upsizeRecipes.map(r=>r.inventoryItemId==='syrup'?row('syrup',30):r)};
let result=suggestUpsizeRecipe(milk.recipes,inventory,[milk,conflict],milk.categoryName);
assert.equal(result.rows[2].quantity,25);
assert.equal(suggestUpsizeRecipe(milk.recipes,inventory,[milk,conflict],milk.categoryName,'conflict').rows[2].quantity,30);
assert.deepEqual(suggestUpsizeRecipe(milk.recipes,inventory,[conflict,milk],milk.categoryName).rows,result.rows);
assert.deepEqual(result.issues,[]);
assert.equal(suggestUpsizeRecipe(milk.recipes,inventory,[milk],milk.categoryName).rows[2].quantity,25);
result=suggestUpsizeRecipe([row('tea',180),row('new',10)],inventory,[milk],milk.categoryName);
assert.deepEqual(result.rows.map(r=>r.quantity),[240,13.75]);
assert.equal(result.issues.length,0);
const matcha={...milk,id:'matcha',categoryName:'Matcha Series',recipes:[row('matcha',25),row('sugar',1),row('cup16',1)],upsizeRecipes:[row('matcha',32),row('sugar',1.5),row('cup22',1)]};
assert.equal(suggestUpsizeRecipe([row('sugar',1)],inventory,[milk,matcha],'Matcha Series').rows[0].quantity,1.5);
assert.equal(suggestUpsizeRecipe([row('sugar',1)],inventory,[milk,matcha],'Milktea Series').rows[0].quantity,2);
const hot={...milk,id:'hot',categoryName:'Hot Coffee Series',recipes:[row('espresso',15),row('hot12',1)],upsizeRecipes:[row('espresso',20),row('hot16',1)]};
assert.deepEqual(recipeSizes(hot.categoryName),{standard:'12oz',upsize:'16oz'});
assert.deepEqual(suggestUpsizeRecipe(hot.recipes,inventory,[hot],hot.categoryName),{rows:hot.upsizeRecipes,issues:[]});
for(const bad of [
  {...milk,isArchived:true}, {...milk,productType:'Food'}, {...milk,upsizePrice:null},
  {...milk,recipes:[row('straw',1)],upsizeRecipes:[row('straw',1)]},
  {...milk,recipes:[...milk.recipes,row('tea',150)]},
  {...milk,recipes:[row('tea',0),row('cup16',1)]}
]) assert.equal(isRecipeReference(bad,inventory),false);
assert.equal(suggestUpsizeRecipe([row('tea',150)],inventory,[{...milk,isArchived:true}],milk.categoryName).rows[0].quantity,206.25);
const noCup=inventory.filter(i=>i.id!=='cup22');
assert.equal(suggestUpsizeRecipe([row('cup16',1)],noCup,[milk],milk.categoryName).rows[0].inventoryItemId,'');
assert.equal(suggestUpsizeRecipe([row('cup16',1)],[...inventory,{...inventory.find(i=>i.id==='cup22'),id:'duplicate'}],[milk],milk.categoryName).rows[0].inventoryItemId,'');
assert.deepEqual(suggestUpsizeRecipe([],inventory,[milk],milk.categoryName),{rows:[],issues:[]});
const powderInventory=[...inventory,{id:'powder',name:'Cookies & Cream Powder'}];
const cookies={...milk,id:'cookies',recipes:[...milk.recipes,row('powder',30)],upsizeRecipes:[...milk.upsizeRecipes,row('powder',35)]};
assert.equal(suggestUpsizeRecipe([row('powder',60)],powderInventory,[milk,cookies],milk.categoryName,'milk').rows[0].quantity,70);
const withoutCup={...milk,recipes:milk.recipes.filter(r=>r.inventoryItemId!=='cup16'),upsizeRecipes:milk.upsizeRecipes.filter(r=>r.inventoryItemId!=='cup22')};
assert.ok(isRecipeReference(withoutCup,inventory));
assert.equal(suggestUpsizeRecipe([row('tea',180)],inventory,[withoutCup],milk.categoryName).rows[0].quantity,240);
assert.equal(suggestUpsizeRecipe([row('new',12)],inventory,[milk],hot.categoryName).rows[0].quantity,16);
assert.equal(suggestUpsizeRecipe([row('tea',0)],inventory,[milk],milk.categoryName).rows[0].quantity,0);
console.log('PASS: automatic proportional amounts, own recipe priority, category rules, deterministic conflicts, new-ingredient fallback, hot/cold cups, packaging, no mutation.');
