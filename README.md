# Burger Town sales dashboard

[Live dashboard](https://burger-town-analytics.vercel.app/) · [Filtered example](https://burger-town-analytics.vercel.app/?from=2025-10-24&to=2025-11-03&outlet=HSR+Layout&kind=Delivery&settlement=SwiggyPay&category=Sides)

A year of sales across six Bengaluru outlets, from 17 June 2025 to 16 June 2026. The workbook contains **300,000 line items** across **110,478 bills**, totalling **₹6,94,80,952** in sales.

![Dashboard showing sales, orders, the monthly revenue trend and outlet rankings](docs/dashboard.png)

The [filtered example](https://burger-town-analytics.vercel.app/?from=2025-10-24&to=2025-11-03&outlet=HSR+Layout&kind=Delivery&settlement=SwiggyPay&category=Sides) answers a specific question. How much did HSR Layout sell in sides through SwiggyPay on delivery orders from 24 October to 3 November? **₹9,582 across 37 bills.** The CSV breaks that total down by menu item, including items on later table pages.

## Run locally

With Node.js 22 and npm installed:

```sh
npm ci
npm run dev
```

The public aggregates are included in the repository. To serve a production build locally, run `npm run build` and `npm run preview`.

## How the numbers work

A bill can contain several items. Sales use **unit price × quantity** for each line, calculated in integer paise. The importer counts distinct bills; two lines on the same bill contribute one order. Average order value is sales divided by matching bills (**₹628.91** overall). After a category filter, the numerator includes only sales in that category. The dashboard labels this *category sales per matching order*.

Dates are inclusive and follow the workbook’s calendar dates. The two June totals cover partial months. Selections within one filter are combined with OR; separate filters are combined with AND.

## Why SQLite and static files?

The input is a fixed Excel export. Python streams it into SQLite once, validates each row, and groups sales by day, outlet, order type, settlement and item. It also computes distinct bill counts per category and across all categories. Summing category bill counts would double-count mixed baskets.

React loads a small overview first. Changing a filter fetches the required monthly aggregates, and a Web Worker filters them off the UI thread. The worker reuses files already fetched during the session. A first full-year filter downloads all 13 calendar-month files. For a continuously changing dataset, a database-backed query API would make more sense.

The seven AI-written notes describe the full period for the network and for individual outlets. Their figures and rankings are checked against SQL. Other filter combinations show a calculated insight. Anyone can explore or export data. Save a preset on the current device, or sign in with Google to reopen, rename and delete presets across devices. [Saved views implementation](accounts/README.md)

## Rebuild and verify

To regenerate the data from the supplied workbook, use Python 3.11 or newer:

```sh
python -m pip install -r requirements.txt
python pipeline/build.py "/path/to/data.xlsx" --database sales.sqlite
python pipeline/notes.py sales.sqlite
python pipeline/verify.py sales.sqlite
```

The last command reconciles published aggregates with independent queries, including the filtered example above. The original workbook and intermediate SQLite database stay local.

```sh
python -m unittest discover -s pipeline
npm test
npm run build
npm run test:browser
```

Browser tests use Playwright with Chrome. Set `CHROME_CHANNEL=msedge` for Edge or `DASHBOARD_URL` to test a live deployment. They check the CSV contents, shared links, keyboard filters and mobile layout. Account tests cover two devices for the same Google identity, isolation between users, session revocation and conflicting edits.

## Deployment and performance

Vercel builds the Vite app with `npm ci` and `npm run build` and publishes `dist/`. To release from the linked checkout, run `vercel deploy --prod`. GitHub Actions also tests pushes to `main` and publishes a [GitHub Pages mirror](https://samaym27.github.io/burger-town-analytics/).

In one fresh Chrome 158 session on Windows (1440 × 1000, unthrottled), the Vercel overview, chart and note appeared in **3.21 s**. The initial view transferred **306 KiB** and requested zero monthly files. The first full-year outlet filter took **2.08 s**; adding another outlet from cache took **93 ms**.

```sh
node scripts/measure.mjs https://burger-town-analytics.vercel.app/
```
