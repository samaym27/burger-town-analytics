import sqlite3
from contextlib import closing
import tempfile
import unittest
from datetime import datetime
from pathlib import Path
from openpyxl import Workbook

from build import FIELDS, build, read_rows


class WorkbookTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.folder = Path(self.tmp.name)

    def workbook(self, rows):
        path = self.folder / "fixture.xlsx"
        wb = Workbook()
        wb.active.append(FIELDS)
        for row in rows:
            wb.active.append(row)
        wb.save(path)
        return path

    def test_repeated_items_split_categories_dates_and_fractional_prices(self):
        line = [
            101,
            "A",
            datetime(2026, 1, 3, 9),
            "Sides",
            "Delivery",
            "Fries",
            59.75,
            2,
            "Card",
            "Town",
        ]
        other = [
            101,
            "A",
            "03-01-2026 09:00:00",
            "Drinks",
            "Delivery",
            "Cola",
            10,
            1,
            "Card",
            "Town",
        ]
        source = self.workbook([line, line, other])
        db_path = self.folder / "raw.sqlite"
        build(source, self.folder / "data", db_path)
        with closing(sqlite3.connect(db_path)) as db, db:
            self.assertEqual(
                db.execute(
                    "SELECT SUM(sales),SUM(units),COUNT(*),COUNT(DISTINCT bill) FROM lines"
                ).fetchone(),
                (24900, 5, 3, 1),
            )

    def test_reject_bad_quantity_and_conflicting_order_metadata(self):
        line = [
            101,
            "A",
            datetime(2026, 1, 3, 9),
            "Sides",
            "Delivery",
            "Fries",
            59.75,
            0,
            "Card",
            "Town",
        ]
        with self.assertRaisesRegex(ValueError, "row 2"):
            list(read_rows(self.workbook([line])))
        line[7] = 1
        other = line.copy()
        other[1] = "B"
        with self.assertRaisesRegex(ValueError, "order spans"):
            build(
                self.workbook([line, other]),
                self.folder / "data",
                self.folder / "bad.sqlite",
            )


if __name__ == "__main__":
    unittest.main()
