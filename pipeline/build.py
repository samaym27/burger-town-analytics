"""Build public aggregates from a private workbook. Run from the repository root."""

import argparse
import hashlib
import json
import sqlite3
from contextlib import closing
import tempfile
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from openpyxl import load_workbook

FIELDS = "BillNo Outlet_Name Order_Datetime Group Order_Type Item Price Quantity Settlement Brand".split()
SCHEMA = """CREATE TABLE lines(bill TEXT, outlet TEXT, day TEXT, ts TEXT, category TEXT,
 kind TEXT, item TEXT, sales INTEGER, units INTEGER, settlement TEXT, brand TEXT)"""


def read_rows(path):
    wb = load_workbook(path, read_only=True, data_only=True)
    try:
        sheet = wb.active
        sheet.reset_dimensions()
        rows = iter(sheet.values)
        header = next(rows)
        indices = [header.index(key) for key in FIELDS]
        for row_no, raw in enumerate(rows, 2):
            try:
                bill, outlet, ts, cat, kind, item, price, qty, pay, brand = (
                    raw[i] for i in indices
                )
                if any(
                    v is None or str(v).strip() == ""
                    for v in (bill, outlet, ts, cat, kind, item, price, qty, pay, brand)
                ):
                    raise ValueError("missing required value")
                if not isinstance(ts, datetime):
                    ts = datetime.strptime(str(ts), "%d-%m-%Y %H:%M:%S")
                cents, units = Decimal(str(price)) * 100, Decimal(str(qty))
                if (
                    cents != int(cents)
                    or units != int(units)
                    or cents < 0
                    or units <= 0
                ):
                    raise ValueError("invalid unit price or quantity")
                yield (
                    str(bill),
                    outlet,
                    ts.date().isoformat(),
                    ts.isoformat(),
                    cat,
                    kind,
                    item,
                    int(cents) * int(units),
                    int(units),
                    pay,
                    brand,
                )
            except (ValueError, ArithmeticError, IndexError) as exc:
                raise ValueError(f"Invalid workbook row {row_no}: {exc}") from exc
    finally:
        wb.close()


def emit(folder, filename, entity):
    data = json.dumps(entity, ensure_ascii=False, separators=(",", ":")).encode()
    tag = hashlib.sha256(data).hexdigest()[:12]
    name = f"{filename}.{tag}.json"
    (folder / name).write_bytes(data)
    return name


def aggregate(db, target):
    target.mkdir(parents=True, exist_ok=True)
    if db.execute(
        """SELECT bill FROM lines GROUP BY bill HAVING MIN(outlet)<>MAX(outlet) OR
        MIN(ts)<>MAX(ts) OR MIN(kind)<>MAX(kind) OR MIN(settlement)<>MAX(settlement)
        OR MIN(brand)<>MAX(brand) LIMIT 1"""
    ).fetchone():
        raise ValueError("An order spans incompatible dimensions")
    dims = {
        col: [r[0] for r in db.execute(f"SELECT DISTINCT {col} FROM lines ORDER BY 1")]
        for col in ("outlet", "kind", "settlement", "category", "item", "brand")
    }
    if len(dims["brand"]) != 1:
        raise ValueError("Expected a single-brand workbook")
    idx = {col: {v: i for i, v in enumerate(values)} for col, values in dims.items()}
    pairs = list(db.execute("SELECT DISTINCT item,category FROM lines ORDER BY item"))
    if len(pairs) != len(dims["item"]):
        raise ValueError("Item belongs to multiple categories")
    m = dict(dims, itemCategory=[idx["category"][cat] for _, cat in pairs])
    m["first"], m["last"] = db.execute("SELECT MIN(day),MAX(day) FROM lines").fetchone()

    def metrics(group):
        sql = (
            "SELECT "
            + group
            + ",SUM(sales),SUM(units),COUNT(*) FROM lines GROUP BY 1 ORDER BY 1"
        )
        return list(db.execute(sql))

    sales, units, lines, orders = db.execute(
        "SELECT SUM(sales),SUM(units),COUNT(*),COUNT(DISTINCT bill) FROM lines"
    ).fetchone()
    m["overview"] = dict(
        sales=sales,
        units=units,
        lines=lines,
        orders=orders,
        days=metrics("day"),
        outlets=metrics("outlet"),
        items=metrics("item"),
    )
    m["months"] = {}
    months = [
        r[0]
        for r in db.execute("SELECT DISTINCT substr(day,1,7) FROM lines ORDER BY 1")
    ]

    def dest(row):
        d, o, k, p, *rest = row
        return [
            int(d[-2:]),
            idx["outlet"][o],
            idx["kind"][k],
            idx["settlement"][p],
            *rest,
        ]

    for month in months:
        bounds = (month + "-01", month + "-31")
        common = (
            " FROM lines WHERE day BETWEEN ? AND ? GROUP BY day,outlet,kind,settlement"
        )
        facts = [
            dest((d, o, k, p, idx["item"][i], s, u, n))
            for d, o, k, p, i, s, u, n in db.execute(
                "SELECT day,outlet,kind,settlement,item,SUM(sales),SUM(units),COUNT(*)"
                + common
                + ",item ORDER BY 1,2,3,4,5",
                bounds,
            )
        ]
        counts = []
        for col, end in [("NULL", ""), ("category", ",category")]:
            for d, o, k, p, c, n in db.execute(
                "SELECT day,outlet,kind,settlement,"
                + col
                + ",COUNT(DISTINCT bill)"
                + common
                + end
                + " ORDER BY 1,2,3,4,5",
                bounds,
            ):
                counts.append(
                    dest((d, o, k, p, -1 if c is None else idx["category"][c], n))
                )
        m["months"][month] = emit(target, month, dict(facts=facts, counts=counts))
    (target / "manifest.json").write_text(
        json.dumps(m, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
    active = set(m["months"].values())
    for path in target.glob("????-??.*.json"):
        if path.name not in active:
            path.unlink()
    return m


def build(source, target, database):
    with closing(sqlite3.connect(database)) as db, db:
        db.execute("DROP TABLE IF EXISTS lines")
        db.execute(SCHEMA)
        db.executemany(
            "INSERT INTO lines VALUES(?,?,?,?,?,?,?,?,?,?,?)", read_rows(source)
        )
        db.execute("CREATE INDEX lines_by_day ON lines(day)")
        db.execute("CREATE INDEX lines_by_bill ON lines(bill)")
        m = aggregate(db, target)
        print(
            {k: m["overview"][k] for k in ("sales", "orders", "lines", "units")},
            flush=True,
        )


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("workbook", type=Path)
    p.add_argument("--output", type=Path, default=Path("public/data"))
    p.add_argument("--database", type=Path)
    args = p.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        build(args.workbook, args.output, args.database or Path(tmp) / "sales.sqlite")
