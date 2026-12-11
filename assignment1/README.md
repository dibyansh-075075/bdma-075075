# bdma-075075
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

## Files

- [Report](Night_Canteen_MongoDB_Report.docx) — generation rules, sample documents,
  relationships, data dictionary, cleaning log and query explanations.
- [MongoDB script](canteen.mongodb.js) — runnable generator, validation and queries.
- [Execution output](mongodb_output.txt) — observed cleaning counts and query results.

The generated sales and cancellations demonstrate the workflow and do not
represent actual canteen activity.

**AI disclosure:** I used ChatGPT to help draft the generator, validation
checks, queries and documentation.
