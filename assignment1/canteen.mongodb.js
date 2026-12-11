// Run with mongosh "mongodb://127.0.0.1:27017" --quiet --file canteen.mongodb.js
const canteen = db.getSiblingDB("night_canteen_dibyansh_assignment");
print("MongoDB server " + canteen.version() + "\n");
const menu = [
  {_id:"M01", name:"Masala Maggi", category:"Snack", priceInr:45},
  {_id:"M02", name:"Veg Sandwich", category:"Snack", priceInr:60},
  {_id:"M03", name:"Tea", category:"Beverage", priceInr:15},
  {_id:"M04", name:"Cold Coffee", category:"Beverage", priceInr:70},
  {_id:"M05", name:"Veg Momos", category:"Snack", priceInr:65},
  {_id:"M06", name:"Paneer Roll", category:"Snack", priceInr:85},
  {_id:"M07", name:"French Fries", category:"Snack", priceInr:55},
  {_id:"M08", name:"Samosa", category:"Snack", priceInr:20},
  {_id:"M09", name:"Hot Coffee", category:"Beverage", priceInr:35},
  {_id:"M10", name:"Lemon Soda", category:"Beverage", priceInr:40}
];
const menuById = new Map(menu.map(item => [item._id, item]));
const categories = ["Snack", "Beverage"];
const statuses = ["Completed", "Cancelled"];
const methods = ["UPI", "Cash"];
const show = (label, value) => print(label + "\n" + EJSON.stringify(value, null, 2) + "\n");

function generateOrders() {
  return Array.from({length:24}, (_, index) => {
    const item = menu[index % 4];
    const at = new Date(Date.UTC(2026, 10, 20 + Math.floor(index / 6), 17, index % 6 * 65));
    const order = {
      _id:"O" + String(index + 1).padStart(3, "0"),
      orderedAt:at.toISOString(),
      status:index % 6 === 5 ? "Cancelled" : "Completed",
      paymentMethod:index % 2 === 0 ? "UPI" : "Cash",
      items:[{menuItemId:item._id, quantity:index % 3 + 1, unitPriceInr:item.priceInr}]
    };
    if (index % 4 === 0) {
      order.items.push({menuItemId:"M03", quantity:1, unitPriceInr:15});
    }
    return order;
  });
}

function generateAdditionalOrders() {
  const line = (item, quantity) => ({
    menuItemId:item._id, quantity, unitPriceInr:item.priceInr
  });
  return Array.from({length:80}, (_, index) => {
    const items = [line(menu[index % menu.length], index % 3 + 1)];
    if (index % 4 === 0) items.push(line(menu[(index + 3) % menu.length], 1));
    return {
      _id:"O" + String(25 + index).padStart(3, "0"),
      orderedAt:new Date(Date.UTC(2026, 10, 24 + Math.floor(index / 6), 17,
        index % 6 * 65)).toISOString(),
      status:(index + 1) % 6 === 0 ? "Cancelled" : "Completed",
      paymentMethod:index % 2 === 0 ? "UPI" : "Cash",
      items
    };
  });
}

const raw = [...generateOrders(), ...generateAdditionalOrders()];
raw[1].items[0].quantity = "2";
delete raw[2].paymentMethod;
raw[3].orderedAt = "2026-11-31T20:15:00.000Z";
raw[4].status = " completed ";
raw[5].items[0].quantity = 0;
raw[6].items[0].menuItemId = "M99";
raw.push(JSON.parse(JSON.stringify(raw[0])));
show("RAW SAMPLE — O002", raw[1]);

function validDate(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime());
  if (typeof value !== "string") return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}

function audit(orders, requireBsonDate) {
  const counts = {rows:orders.length, duplicates:0, missingRequired:0,
    inconsistentTypes:0, invalidDates:0, outsideServiceHours:0,
    invalidCategories:0, invalidRanges:0, brokenReferences:0};
  const seen = new Set();
  const missing = value => value === undefined || value === null || value === "";
  for (const order of orders) {
    if (seen.has(order._id)) counts.duplicates++;
    seen.add(order._id);
    const lines = Array.isArray(order.items) ? order.items : [];
    const required = [order._id, order.orderedAt, order.status, order.paymentMethod, order.items,
      ...lines.flatMap(line => [line.menuItemId, line.quantity, line.unitPriceInr])];
    if (required.some(missing)) counts.missingRequired++;
    const wrongString = value => !missing(value) && typeof value !== "string";
    const wrongNumber = value => !missing(value) && typeof value !== "number";
    if ([order._id, order.status, order.paymentMethod].some(wrongString) ||
        (!missing(order.items) && !Array.isArray(order.items)) ||
        (!missing(order.orderedAt) && (requireBsonDate ?
          !(order.orderedAt instanceof Date) : typeof order.orderedAt !== "string")) ||
        lines.some(line => wrongString(line.menuItemId) ||
          wrongNumber(line.quantity) || wrongNumber(line.unitPriceInr))) counts.inconsistentTypes++;
    if (!missing(order.orderedAt)) {
      if (!validDate(order.orderedAt)) counts.invalidDates++;
      else {
        const localHour = new Date(new Date(order.orderedAt).getTime() + 330 * 60000).getUTCHours();
        if (localHour >= 6 && localHour < 22) counts.outsideServiceHours++;
      }
    }
    if ((!missing(order.status) && !statuses.includes(order.status)) ||
        (!missing(order.paymentMethod) && !methods.includes(order.paymentMethod))) counts.invalidCategories++;
    const outOfRange = (value, min, max) => typeof value === "number" &&
      (!Number.isInteger(value) || value < min || value > max);
    if ((Array.isArray(order.items) && !lines.length) ||
        lines.some(line => outOfRange(line.quantity, 1, 10) ||
          outOfRange(line.unitPriceInr, 1, 500))) counts.invalidRanges++;
    if (lines.some(line => !missing(line.menuItemId) && !menuById.has(line.menuItemId))) {
      counts.brokenReferences++;
    }
  }
  return counts;
}

function auditMenu(catalog) {
  const seen = new Set();
  return catalog.reduce((invalid, item) => {
    const valid = /^M\d{2}$/.test(item._id) && !seen.has(item._id) &&
      typeof item.name === "string" && item.name.trim().length > 0 &&
      categories.includes(item.category) && Number.isInteger(item.priceInr) &&
      item.priceInr >= 1 && item.priceInr <= 500;
    seen.add(item._id);
    return invalid + Number(!valid);
  }, 0);
}

show("BEFORE CLEANING", audit(raw, false));
const orders = [];
const seen = new Set();
const cleaningLog = [];
for (const original of raw) {
  const order = JSON.parse(JSON.stringify(original));
  const log = action => cleaningLog.push({orderId:order._id, action});
  if (seen.has(order._id)) {
    log("Removed exact duplicate");
    continue;
  }
  seen.add(order._id);
  const statusByCase = statuses.find(status => status.toLowerCase() === order.status.trim().toLowerCase());
  if (statusByCase && statusByCase !== order.status) {
    order.status = statusByCase;
    log("Standardized status to Completed");
  }
  for (const line of order.items) {
    if (typeof line.quantity === "string" && /^\d+$/.test(line.quantity)) {
      line.quantity = Number(line.quantity);
      log("Converted quantity text to integer");
    }
  }
  if (validDate(order.orderedAt)) order.orderedAt = new Date(order.orderedAt);
  const reasons = audit([order], true);
  const failures = Object.keys(reasons).filter(key => key !== "rows" && reasons[key] > 0);
  if (failures.length) log("Quarantined: " + failures.join(", "));
  else orders.push(order);
}

show("CLEANING LOG", cleaningLog);
const after = audit(orders, true);
const invalidMenu = auditMenu(menu);
show("AFTER CLEANING", after);
show("INVALID MENU DOCUMENTS", invalidMenu);
if (invalidMenu || Object.entries(after).some(([key, value]) => key !== "rows" && value > 0)) {
  throw new Error("Validation failed before insert");
}

const id = pattern => ({bsonType:"string", pattern});
const integer = (minimum, maximum) => ({bsonType:"int", minimum, maximum});
const schema = (properties, required = Object.keys(properties)) =>
  ({bsonType:"object", required, properties, additionalProperties:false});

function prepareCollection(name, validator) {
  const options = {validator:{$jsonSchema:validator}, validationLevel:"strict", validationAction:"error"};
  const result = canteen.getCollectionNames().includes(name)
    ? canteen.runCommand({collMod:name, ...options})
    : canteen.createCollection(name, options);
  if (result.ok !== 1) throw new Error("Could not prepare " + name);
}

prepareCollection("menu_items", schema({
  _id:id("^M[0-9]{2}$"), name:{bsonType:"string", minLength:1},
  category:{enum:categories}, priceInr:integer(1,500)
}));
prepareCollection("orders", schema({
  _id:id("^O[0-9]{3}$"), orderedAt:{bsonType:"date"}, status:{enum:statuses},
  paymentMethod:{enum:methods},
  items:{bsonType:"array", minItems:1, items:schema({
    menuItemId:id("^M[0-9]{2}$"), quantity:integer(1,10), unitPriceInr:integer(1,500)
  })}
}));

// Refresh only the assignment fixture IDs so reruns produce the same output.
canteen.orders.deleteMany({_id:{$in:raw.map(order => order._id)}});
canteen.menu_items.deleteMany({_id:{$in:menu.map(item => item._id)}});
show("INSERT MENU", canteen.menu_items.insertMany(menu));
show("INSERT ORDERS", canteen.orders.insertMany(orders));
show("SAMPLE MENU DOCUMENT", canteen.menu_items.findOne({_id:"M01"}));
show("SAMPLE ORDER DOCUMENT", canteen.orders.findOne({_id:"O001"}));

show("Q1 — Latest five completed UPI orders", canteen.orders.find(
  {status:"Completed", paymentMethod:"UPI"},
  {_id:1, orderedAt:1, paymentMethod:1}
).sort({orderedAt:-1, _id:1}).limit(5).toArray());

show("Q2 — Counts", {menu:canteen.menu_items.countDocuments({}),
  orders:canteen.orders.countDocuments({}),
  completed:canteen.orders.countDocuments({status:"Completed"}),
  cancelled:canteen.orders.countDocuments({status:"Cancelled"})});

show("Q3 — Orders containing at least two teas on the same line",
  canteen.orders.find({items:{$elemMatch:{menuItemId:"M03", quantity:{$gte:2}}}},
    {_id:1}).sort({_id:1}).toArray());

show("Q4 — Completed-order units and sales by menu category", canteen.orders.aggregate([
  {$match:{status:"Completed"}}, {$unwind:"$items"},
  {$lookup:{from:"menu_items", localField:"items.menuItemId", foreignField:"_id", as:"menu"}},
  {$unwind:"$menu"},
  {$group:{_id:"$menu.category", units:{$sum:"$items.quantity"},
    salesInr:{$sum:{$multiply:["$items.quantity", "$items.unitPriceInr"]}}}},
  {$sort:{salesInr:-1, _id:1}}
]).toArray());

const broken = canteen.orders.aggregate([
  {$unwind:"$items"},
  {$lookup:{from:"menu_items", localField:"items.menuItemId", foreignField:"_id", as:"menu"}},
  {$match:{"menu.0":{$exists:false}}},
  {$project:{_id:1, "items.menuItemId":1}}
]).toArray();
show("Q5 — Broken references after loading", broken);
if (broken.length) throw new Error("Found broken references after loading");
if (after.rows + cleaningLog.filter(entry => entry.action.startsWith("Quarantined")).length !== 104 || after.rows !== 100) {
  throw new Error("Unexpected count of unique orders");
}
