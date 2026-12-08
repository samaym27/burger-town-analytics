"""Compare public aggregates with independent direct SQL queries on the private import."""

import json
import sqlite3
from contextlib import closing
import sys
from pathlib import Path


def reconcile(db, folder):
    m = json.loads((folder / "manifest.json").read_text(encoding="utf-8"))
    chunks = {k: json.loads((folder / v).read_text()) for k, v in m["months"].items()}
    scenarios = [
        (m["first"], m["last"], None, None, None, None),
        (m["first"], m["first"], None, None, None, None),
        (m["last"], m["last"], None, None, None, None),
        ("2025-10-24", "2025-11-03", "HSR Layout", "Delivery", "SwiggyPay", "Sides"),
        ("2026-02-01", "2026-02-28", "Whitefield", None, None, "Burgers"),
        (m["first"], m["last"], None, "Dine-In", "SwiggyPay", None),
    ]
    for lo, hi, out, kind, pay, cat in scenarios:
        where = ["day BETWEEN ? AND ?"]
        args = [lo, hi]
        for key, v in [
            ("outlet", out),
            ("kind", kind),
            ("settlement", pay),
            ("category", cat),
        ]:
            if v:
                where.append(key + "=?")
                args.append(v)
        conditions = " AND ".join(where)
        expected = db.execute(
            "SELECT COALESCE(SUM(sales),0),COALESCE(SUM(units),0),COUNT(*),COUNT(DISTINCT bill) FROM lines WHERE "
            + conditions,
            args,
        ).fetchone()
        items = dict(
            db.execute(
                "SELECT item,SUM(sales) FROM lines WHERE "
                + conditions
                + " GROUP BY item",
                args,
            )
        )
        total = [0, 0, 0, 0]
        item_sales = {}
        for month, part in chunks.items():
            if month < lo[:7] or month > hi[:7]:
                continue

            def match(d, o, k, p):
                return (
                    lo <= f"{month}-{d:02}" <= hi
                    and (out is None or out == m["outlet"][o])
                    and (kind is None or kind == m["kind"][k])
                    and (pay is None or pay == m["settlement"][p])
                )

            for d, o, k, p, i, s, u, n in part["facts"]:
                if match(d, o, k, p) and (
                    cat is None or m["category"][m["itemCategory"][i]] == cat
                ):
                    total[0] += s
                    total[1] += u
                    total[2] += n
                    name = m["item"][i]
                    item_sales[name] = item_sales.get(name, 0) + s
            for d, o, k, p, c, n in part["counts"]:
                if match(d, o, k, p) and c == (
                    -1 if cat is None else m["category"].index(cat)
                ):
                    total[3] += n
        assert tuple(total) == expected, (args, total, expected)
        assert item_sales == items, args
        print("OK", args, total)
    assert [m["overview"][k] for k in ("sales", "units", "lines", "orders")] == [
        6948095200,
        434448,
        300000,
        110478,
    ]


if __name__ == "__main__":
    with closing(sqlite3.connect(sys.argv[1])) as db, db:
        reconcile(db, Path("public/data"))
