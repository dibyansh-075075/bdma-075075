// Run with standalone mongosh from assignment2 after running prepare.py.
const fs = require("fs");
const source = JSON.parse(fs.readFileSync("generated/order_lines.json", "utf8"));
const controls = JSON.parse(fs.readFileSync("generated/controls.json", "utf8"));
const retail = db.getSiblingDB("bdma_075075_indian_retail");
const lines = retail.order_lines;

const show = (label, value) => print(label + "\n" + EJSON.stringify(value, null, 2) + "\n");
function verify(actual, expected, label) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error("Reconciliation failed: " + label);
  }
}

// Refresh the dedicated assignment collection on reruns.
lines.deleteMany({});
lines.insertMany(source);

const total = lines.aggregate([
  {$group:{_id:null, salesMinor:{$sum:"$salesMinor"}, profitMinor:{$sum:"$profitMinor"},
    quantity:{$sum:"$quantity"}}}
]).toArray()[0];
const orderCount = lines.aggregate([
  {$group:{_id:"$orderId"}}, {$count:"orders"}
]).toArray()[0].orders;
verify(lines.countDocuments({}), controls.audit.cleanLines, "clean lines");
verify(orderCount, controls.orderCount, "distinct orders");
verify({salesMinor:total.salesMinor, profitMinor:total.profitMinor, quantity:total.quantity},
  controls.totals, "sales, profit and quantity");
show("LOADED AND RECONCILED", {
  mongodbVersion:retail.version(), lines:lines.countDocuments({}), orders:orderCount,
  sales:total.salesMinor / 100, profit:total.profitMinor / 100, quantity:total.quantity
});

const subcategories = lines.aggregate([
  {$group:{_id:{category:"$category", subcategory:"$subcategory"},
    salesMinor:{$sum:"$salesMinor"}, profitMinor:{$sum:"$profitMinor"},
    quantity:{$sum:"$quantity"}, lineCount:{$sum:1}}},
  {$sort:{"_id.category":1, "_id.subcategory":1}}
]).toArray();
verify(subcategories.map(row => [row._id.category, row._id.subcategory,
  row.salesMinor, row.profitMinor, row.quantity, row.lineCount]),
  controls.subcategories, "all subcategory totals");

const salesValues = subcategories.map(row => row.salesMinor).sort((a, b) => a - b);
const salesFloor = (salesValues[Math.floor((salesValues.length - 1) / 2)] +
  salesValues[Math.ceil((salesValues.length - 1) / 2)]) / 2;
const overallMargin = total.profitMinor / total.salesMinor;
const p1 = lines.aggregate([
  {$group:{_id:{category:"$category", subcategory:"$subcategory"},
    salesMinor:{$sum:"$salesMinor"}, profitMinor:{$sum:"$profitMinor"}}},
  {$set:{margin:{$divide:["$profitMinor","$salesMinor"]}}},
  {$sort:{salesMinor:-1,"_id.subcategory":1}},
  {$project:{_id:0, category:"$_id.category", subcategory:"$_id.subcategory",
    sales:{$divide:["$salesMinor",100]}, profit:{$divide:["$profitMinor",100]},
    marginPct:{$round:[{$multiply:["$margin",100]},2]},
    review:{$and:[{$gte:["$salesMinor",salesFloor]},{$lt:["$margin",overallMargin]}]}}}
]).toArray();
show("P1 — PROFITABILITY REVIEW THRESHOLDS", {
  medianSubcategorySales:salesFloor / 100, overallMarginPct:overallMargin * 100
});
show("P1 — ALL SUBCATEGORIES WITH REVIEW FLAGS", p1);

const baskets = [
  {$group:{_id:"$orderId", items:{$addToSet:"$subcategory"}}}
];
const itemCounts = lines.aggregate([
  ...baskets, {$unwind:"$items"},
  {$group:{_id:"$items", orders:{$sum:1}}}, {$sort:{_id:1}}
]).toArray();
verify(itemCounts.map(row => [row._id,row.orders]), Object.entries(controls.itemOrders),
  "subcategory marginal order counts");

const observedPairs = lines.aggregate([
  ...baskets, {$set:{left:"$items", right:"$items"}},
  {$unwind:"$left"}, {$unwind:"$right"},
  {$match:{$expr:{$lt:["$left","$right"]}}},
  {$group:{_id:{a:"$left", b:"$right"}, together:{$sum:1}}},
  {$sort:{"_id.a":1,"_id.b":1}}
]).toArray();
verify(observedPairs.map(row => [row._id.a,row._id.b,row.together]), controls.pairs,
  "all observed pair counts");

const marginals = new Map(itemCounts.map(row => [row._id,row.orders]));
const minimumPairOrders = 25;
const pairs = observedPairs.map(row => {
  const aOrders = marginals.get(row._id.a);
  const bOrders = marginals.get(row._id.b);
  return {a:row._id.a, b:row._id.b, aOrders, bOrders, together:row.together,
    supportPct:100 * row.together / orderCount,
    lift:row.together * orderCount / (aOrders * bOrders)};
});
const highestVolume = [...pairs].sort((a,b) => b.together - a.together).slice(0,5);
const candidates = pairs.filter(pair => pair.together >= minimumPairOrders && pair.lift > 1)
  .sort((a,b) => b.lift - a.lift || b.together - a.together);
show("P2 — MOST FREQUENT PAIRS", highestVolume);
show("P2 — BUNDLE CANDIDATES (AT LEAST 25 ORDERS AND LIFT ABOVE 1)", candidates);
show("RECONCILIATION PASSED", {subcategories:subcategories.length,
  distinctOrders:orderCount, observedPairs:observedPairs.length, bundleCandidates:candidates.length,
  independentCsvChecks:true});
