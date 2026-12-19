# Assignment 2 — Profitability and Product Bundles in Indian E-Commerce

**Dibyansh Joshi · Roll No. 075075 · Section L · PGDM (BDA-07)**

## Dataset and scope

I used the Order Details CSV from Ben Roshan's Indian E-Commerce dataset. Kaggle lists it under CC0 Public Domain. The uploader received the dataset from a university and identifies the original author as unknown. The findings describe this practice dataset. [Kaggle source](https://www.kaggle.com/datasets/benroshan/ecommerce-data)

The analysis covers the full file, with **1,500 order lines across 500 orders**. Each MongoDB document represents one order line. The collection groups lines from the same order using `orderId`. It uses one CSV and one collection, `bdma_075075_indian_retail.order_lines`. The CSV has no date column, so the analysis uses the full dataset without time comparisons. The Indian context motivates displaying amounts in rupees. The CSV itself contains no currency field.

## Data dictionary

| Source field | MongoDB field | Type and interpretation |
|---|---|---|
| CSV row position | `_id` | Integer source row number. Unique within the file, with the header on row 1. |
| Order ID | `orderId` | String order identifier. It can repeat across lines. |
| Amount | `salesMinor` | Integer sales amount in hundredths of the display currency. The value is a line total. |
| Profit | `profitMinor` | Signed integer profit in hundredths of the display currency. Negative values are retained. |
| Quantity | `quantity` | Positive integer number of units. |
| Category | `category` | String product category. |
| Sub-Category | `subcategory` | String product subcategory, with the Handkerchief spelling standardised. |

## Cleaning and validation

| Check | Observed | Treatment |
|---|---:|---|
| Rows before and after | 1,500 → 1,500 | All lines passed the required field, ID, and numeric checks. |
| Blank rows and missing-field rows | 0 and 0 | No removals. |
| Exact repeated source rows | 0 | Repeated order IDs are expected. The script would report exact repeats without assuming that identical lines are accidental. |
| Invalid IDs, amounts, or quantities | 0 | Order IDs match the source pattern. Sales and quantities are positive and monetary amounts parse to integer hundredths. |
| Spelling | 198 lines | Standardised `Hankerchief` to `Handkerchief`. |
| Negative profit | 503 lines | Retained as recorded losses. |
| Subcategory mapped to multiple categories | 0 | The pair analysis can identify groups by subcategory name. |

After loading, MongoDB matched independent Python checks on **1,500 lines, 500 orders, 5,615 units, ₹4,31,502 in sales and ₹23,955 in profit**. It also matched each of the 17 subcategory totals, each subcategory's order count, and all 136 observed pair counts. See the [preparation log](preparation_output.txt) and [MongoDB output](mongodb_output.txt).

## Problem 1 — Which high-sales subcategories should the category manager review for weak profitability?

**Stakeholder and decision.** The category manager needs to prioritise subcategories for a review of prices, discounts or costs. The population is all validated order lines in the CSV. The analysis uses sales, profit, category and subcategory.

**Query and thresholds.** Group by category and subcategory and sum line sales and profit. Divide total profit by total sales for the weighted margin. Flag subcategories with sales at least equal to the median subcategory sales (**₹21,728**) and margin below the portfolio margin (**5.55%**, from ₹23,955 ÷ ₹4,31,502). These are relative screening thresholds for this dataset. The query compares unrounded margins.

| Subcategory flagged | Sales | Profit | Margin |
|---|---:|---:|---:|
| Saree | ₹53,511 | ₹352 | 0.66% |
| Phones | ₹46,119 | ₹2,207 | 4.79% |
| Electronic Games | ₹39,168 | −₹1,236 | −3.16% |
| Chairs | ₹34,222 | ₹577 | 1.69% |
| Tables | ₹22,614 | −₹4,011 | −17.74% |

**Recommendation.** Review **Tables** first because they have the largest loss among flagged subcategories, then review **Electronic Games**. Check the economics of **Saree** separately because it has the highest sales of the flagged groups but generates only ₹352 of recorded profit. The CSV provides no breakdown of discounting, supplier costs, shipping or returns, so it cannot establish what caused the weak margins.

## Problem 2 — Which subcategory pairs should the merchandising manager test as bundles?

**Stakeholder and decision.** The merchandising manager needs to select a pair for a small bundle or cross-sell test. The population is all **500 distinct orders**, including orders with a single subcategory. The analysis uses order ID and subcategory.

**Query and metrics.** Group by order ID and use `$addToSet` to count a subcategory once per order. Generate pairs from the distinct labels and keep only the alphabetical orientation so each unordered pair counts once per order. Separately count how many orders contain each individual subcategory. Divide pair orders by 500 for the share of orders. Calculate lift as **pair orders × 500 ÷ (orders containing A × orders containing B)**. Shortlist pairs with at least **25 orders** (5% of baskets) and lift above 1. The volume floor avoids ranking rare pairs on lift alone.

| Pair | Orders with A | Orders with B | Orders with both | Share of all orders | Lift |
|---|---:|---:|---:|---:|---:|
| Handkerchief + Stole | 138 | 157 | 59 | 11.8% | 1.36× |
| Saree + Stole | 156 | 157 | 58 | 11.6% | 1.18× |
| Saree + Skirt | 156 | 56 | 28 | 5.6% | 1.60× |

**Recommendation.** Test **Handkerchief + Stole** first. It has the broadest observed reach and appeared together on 59 orders, versus about 43.3 expected if the two subcategories appeared independently. **Saree + Skirt** has the highest lift among qualifying pairs and a smaller observed audience. Treat both as candidates for testing. Basket co-occurrence provides no estimate of incremental sales or margin from a promotion.

## Reproduce the results

With Python 3, a running local MongoDB server and standalone `mongosh`, run these commands from the `assignment2` directory.

```sh
python prepare.py
mongosh "mongodb://127.0.0.1:27017" --quiet --file analyse.mongodb.js
```

The Python script uses the standard library and creates the cleaned JSON and independent controls under `generated/`. The MongoDB script refreshes the dedicated `bdma_075075_indian_retail.order_lines` collection, loads those rows, runs the aggregations and stops if the totals disagree. The recorded output came from MongoDB 7.0.22. A second run produced identical output.

**AI disclosure.** I used ChatGPT to help prepare the data checks, query scripts, and analysis write-up.
