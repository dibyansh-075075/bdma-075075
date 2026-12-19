"""Clean the source CSV and independently compute the MongoDB control totals."""
import csv
import json
import re
from collections import Counter, defaultdict
from decimal import Decimal
from itertools import combinations
from pathlib import Path


SOURCE = Path("data/order_details.csv")
OUTPUT = Path("generated")
FIELDS = ("Order ID", "Amount", "Profit", "Quantity", "Category", "Sub-Category")


def minor_units(value):
    amount = Decimal(value) * 100
    if not amount.is_finite() or amount != amount.to_integral_value():
        raise ValueError(f"Invalid monetary value: {value}")
    return int(amount)


def main():
    audit = Counter({key: 0 for key in (
        "rawLines", "blankRows", "missingFieldRows", "exactDuplicateRows",
        "invalidRows", "whitespaceAdjustedRows", "handkerchiefLabelsCorrected",
        "negativeProfitLinesRetained",
    )})
    seen_rows = set()
    lines = []
    with SOURCE.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise ValueError("Unexpected CSV header")
        for row in reader:
            audit["rawLines"] += 1
            if None in row or any(value is None for value in row.values()):
                raise ValueError(f"Malformed CSV row {reader.line_num}")
            original = tuple(row[field] for field in FIELDS)
            order, amount, profit, units, category, subcategory = cleaned = tuple(
                value.strip() for value in original
            )
            if not any(cleaned):
                audit["blankRows"] += 1
                continue
            if not all(cleaned):
                audit["missingFieldRows"] += 1
                continue
            try:
                sales, profit_value, quantity = minor_units(amount), minor_units(profit), int(units)
                if not re.fullmatch(r"B-\d+", order) or sales <= 0 or quantity <= 0:
                    raise ValueError("Invalid order ID, amount or quantity")
            except (ValueError, ArithmeticError):
                audit["invalidRows"] += 1
                continue
            if original in seen_rows:
                audit["exactDuplicateRows"] += 1
            seen_rows.add(original)
            audit["whitespaceAdjustedRows"] += original != cleaned
            if subcategory == "Hankerchief":
                subcategory = "Handkerchief"
                audit["handkerchiefLabelsCorrected"] += 1
            audit["negativeProfitLinesRetained"] += profit_value < 0
            lines.append(dict(_id=reader.line_num, orderId=order, category=category,
                              subcategory=subcategory, salesMinor=sales,
                              profitMinor=profit_value, quantity=quantity))

    categories = defaultdict(set)
    groups = defaultdict(lambda: [0, 0, 0, 0])
    orders = defaultdict(set)
    for line in lines:
        key = line["category"], line["subcategory"]
        categories[line["subcategory"]].add(line["category"])
        group = groups[key]
        group[0] += line["salesMinor"]
        group[1] += line["profitMinor"]
        group[2] += line["quantity"]
        group[3] += 1
        orders[line["orderId"]].add(line["subcategory"])

    item_orders = Counter()
    pairs = Counter()
    for items in orders.values():
        item_orders.update(items)
        pairs.update(combinations(sorted(items), 2))

    audit["cleanLines"] = len(lines)
    audit["multiCategorySubcategories"] = sum(len(values) > 1 for values in categories.values())
    if audit["multiCategorySubcategories"]:
        raise ValueError("A subcategory maps to multiple categories")
    assert len(lines) + sum(audit[k] for k in ("blankRows", "missingFieldRows", "invalidRows")) == audit["rawLines"]
    totals = {field: sum(line[field] for line in lines) for field in ("salesMinor", "profitMinor", "quantity")}
    controls = dict(audit=audit, orderCount=len(orders), totals=totals,
                    subcategories=[[cat, sub, *values] for (cat, sub), values in sorted(groups.items())],
                    itemOrders=dict(sorted(item_orders.items())),
                    pairs=[[a, b, n] for (a, b), n in sorted(pairs.items())])
    OUTPUT.mkdir(exist_ok=True)
    (OUTPUT / "order_lines.json").write_text(json.dumps(lines, indent=2) + "\n", encoding="utf-8")
    (OUTPUT / "controls.json").write_text(json.dumps(controls, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(dict(audit=audit, orderCount=len(orders), totals=totals,
                          subcategoryCount=len(groups), observedPairs=len(pairs)), indent=2))


if __name__ == "__main__":
    main()
