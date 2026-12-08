"""Reconcile the AI-authored reading notes with the aggregate evidence before release."""

import json
import sqlite3
from contextlib import closing
import sys
from pathlib import Path


def make_notes(db, manifest):
    copies = {
        "All outlets": (
            "Menu mix",
            "Burgers and combos together account for over two-thirds of sales.",
            "SELECT SUM(sales) FROM lines WHERE category IN ('Burgers','Combos')",
            "Burger and combo sales",
        ),
        "HSR Layout": (
            "Order channels",
            "Dine-in contributes more sales at HSR Layout than either delivery or takeaway.",
            "SELECT SUM(sales) FROM lines WHERE outlet=? AND kind='Dine-In'",
            "Dine-in sales",
        ),
        "Indiranagar": (
            "Outlet comparison",
            "Indiranagar is the second-largest outlet by sales across the reporting period.",
            "SELECT SUM(sales) FROM lines WHERE outlet=?",
            "Outlet sales",
        ),
        "JP Nagar": (
            "Menu mix",
            "Burgers account for more than a third of JP Nagar’s sales.",
            "SELECT SUM(sales) FROM lines WHERE outlet=? AND category='Burgers'",
            "Burger sales",
        ),
        "Koramangala": (
            "Outlet comparison",
            "Koramangala ranks first in sales and accounts for just under a quarter of the network total.",
            "SELECT SUM(sales) FROM lines WHERE outlet=?",
            "Outlet sales",
        ),
        "MG Road": (
            "Order channels",
            "Delivery accounts for more than a third of MG Road’s sales.",
            "SELECT SUM(sales) FROM lines WHERE outlet=? AND kind='Delivery'",
            "Delivery sales",
        ),
        "Whitefield": (
            "Menu mix",
            "Combos account for nearly three in every ten rupees spent at Whitefield.",
            "SELECT SUM(sales) FROM lines WHERE outlet=? AND category='Combos'",
            "Combo sales",
        ),
    }
    rank = [
        r[0]
        for r in db.execute(
            "SELECT outlet FROM lines GROUP BY outlet ORDER BY SUM(sales) DESC"
        )
    ]
    notes = {}
    for scope, (topic, text, sql, label) in copies.items():
        val = db.execute(sql, (scope,) if "?" in sql else ()).fetchone()[0]
        network = scope in ("All outlets", "Indiranagar", "Koramangala")
        total = (
            manifest["overview"]["sales"]
            if network
            else db.execute(
                "SELECT SUM(sales) FROM lines WHERE outlet=?", (scope,)
            ).fetchone()[0]
        )
        ratio = val / total
        valid = {
            "All outlets": ratio > 2 / 3,
            "HSR Layout": db.execute(
                "SELECT kind FROM lines WHERE outlet=? GROUP BY kind ORDER BY SUM(sales) DESC LIMIT 1",
                (scope,),
            ).fetchone(),
            "Indiranagar": rank.index(scope) == 1 if scope in rank else False,
            "JP Nagar": ratio > 1 / 3,
            "Koramangala": rank[0] == scope and 0.23 < ratio < 0.25,
            "MG Road": ratio > 1 / 3,
            "Whitefield": 0.28 < ratio < 0.31,
        }
        if scope == "HSR Layout":
            assert valid[scope] == ("Dine-In",)
        else:
            assert valid[scope], scope
        notes[scope] = dict(
            topic=topic,
            text=text,
            value=val,
            label=label,
            base=total,
            baseLabel="Network sales" if network else "Outlet sales",
        )
    return dict(version=list(manifest["months"].values()), notes=notes)


if __name__ == "__main__":
    folder = Path("public/data")
    with closing(sqlite3.connect(sys.argv[1])) as db, db:
        notes = make_notes(db, json.loads((folder / "manifest.json").read_text()))
    (folder / "notes.json").write_text(
        json.dumps(notes, ensure_ascii=False, separators=(",", ":")), encoding="utf-8"
    )
