# Assignment 1 — MongoDB Basics & Data Preparation

**Dibyansh Joshi | Roll No. 075075 | Section L**

This assignment models a student-managed night canteen using synthetic data.
Each order contains embedded line items that reference the menu catalogue.

## Run the assignment

With a local MongoDB server running, run this command from the `assignment1` folder:

```sh
mongosh "mongodb://127.0.0.1:27017" --quiet --file canteen.mongodb.js
```

The script generates the data, validates and cleans it, loads it into MongoDB,
then runs the queries. The run starts with 105 raw order records and produces
100 clean orders and 10 menu items. It verifies 84 completed orders,
16 cancelled orders and zero broken menu references.

## Cleaning and validation

The generator starts with **105 raw order records**. It removes one exact duplicate and quarantines four orders with a missing payment method, an invalid date, a zero quantity, or an unmatched menu item. Two other orders are repaired and retained by converting a quantity to an integer and standardising a status label.

| Validation check | Before | After |
|---|---:|---:|
| Order records | 105 | 100 |
| Exact duplicate | 1 | 0 |
| Missing required value | 1 | 0 |
| Inconsistent quantity type | 1 | 0 |
| Invalid date | 1 | 0 |
| Category or status variant | 1 | 0 |
| Out-of-range value | 1 | 0 |
| Broken menu reference | 1 | 0 |

The [execution transcript](mongodb_output.txt) records the affected order IDs, each action, and the checks repeated after cleaning.

## Evidence from the final run

- [Collection and status counts](evidence/collection_counts.png) shows 10 menu items, 100 orders, 84 completed orders, and 16 cancelled orders.
- [Relationship query and reference check](evidence/relationship_queries.png) shows the completed-order sales by catalogue category and the empty result for unmatched menu references. The sales query uses the category from the catalogue and the unit price recorded in each order line.

These images reproduce excerpts from the captured MongoDB 7.0.22 execution transcript. The original run was on a local MongoDB instance.

## Files

- [Report](Night_Canteen_MongoDB_Report.docx) — generation rules, sample documents,
  relationships, data dictionary, cleaning log and query explanations.
- [MongoDB script](canteen.mongodb.js) — runnable generator, validation and queries.
- [Execution output](mongodb_output.txt) — observed cleaning counts and query results.

The generated sales and cancellations demonstrate the workflow and do not
represent actual canteen activity.

**AI disclosure:** I used ChatGPT to help draft the generator, validation
checks, queries and documentation.
