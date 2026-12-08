# Burger Town sales dashboard

[Open the live dashboard](https://samaym27.github.io/burger-town-analytics/) · [Explore a filtered example](https://samaym27.github.io/burger-town-analytics/?from=2025-10-24&to=2025-11-03&outlet=HSR+Layout&kind=Delivery&settlement=SwiggyPay&category=Sides)

![Sales overview with five metrics, a revenue trend, ranked outlets and a menu-mix insight](docs/dashboard.png)

This dashboard explores one year of order line items across six Bengaluru outlets. The workbook identifies the brand as Burger Town. The overview is public. Sign-in is available for saving filter presets.

## Try a business question

How much did HSR Layout sell in sides on deliveries settled through SwiggyPay from 24 October through 3 November 2025? The linked example returns **₹9,582 across 37 bills, 78 units and 49 line items**. Download the CSV to see each matching item. Reset the filters to compare all six outlets.

The complete workbook covers **17 June 2025 through 16 June 2026**. It contains **300,000 line items, 110,478 bills, 434,448 units, and ₹6,94,80,952 in sales**. Average order value is **₹628.91**.

## Run locally

Use Node.js 22 and npm. The reviewed aggregates are committed, so a fresh checkout can run immediately.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. For a production build, run `npm run build` followed by `npm run preview`. The default live and local UI link to the separately hosted saved-view service. A saved view opens the public dashboard.

## Data decisions

The input is a fixed Excel snapshot. A Python importer streams its rows through openpyxl into SQLite, normalises timestamps, and checks required fields and numeric values. It retains repeated line items and checks that each bill belongs to one timestamp, outlet, order type, brand and settlement. SQLite is used during preparation. The deployed frontend reads static aggregates, so reviewers can open it without a database connection or a service waking up.

The homepage reads a small manifest with totals and breakdowns, plus a file of reviewed insights. A filter change loads the relevant monthly files. Each file has two sets of daily records. One groups sales, units and line counts by outlet, order type, settlement and item. The other holds distinct bill counts for each category and for all categories together. Numeric dimension IDs keep these files compact. A Web Worker filters them off the UI thread and retains downloaded data for the session. Filenames include content hashes. Stale worker responses are ignored when filters change quickly.

This arrangement suits a fixed year of data. A first filter spanning the whole year downloads all 13 calendar-month files. A continuously updating dataset or line-level drill-down would favour a query API and a database at runtime. The public extracts omit bill IDs and original timestamps.

### Metric definitions

| Metric | Calculation |
| --- | --- |
| Sales | Sum of unit price × quantity, using integer paise. The workbook supplies no separate tax, fee, cost or discount fields. |
| Orders | Distinct BillNo values with at least one matching line. |
| Average order value | Matching sales divided by matching bills. A selected category is labelled “Category sales per matching order”. |
| Units / line items | Sum of quantity / count of matching source rows. |
| Item share | Item sales divided by total sales in the active selection. |

Multiple selections within a filter use OR. Different filters use AND. Dates include both endpoints and use the local calendar date stored in the workbook. A bill with burgers and drinks can contribute to both category views. Precomputing the all-category bill count keeps the overall total accurate. The date boundaries leave both June periods incomplete.

## Features

- Daily, weekly and monthly revenue trends, ranked outlet bars and a sortable, paginated menu table. The trend also has an accessible data listing.
- Shareable filters, date presets and CSV export of all matching menu items, including those on subsequent table pages.
- Mobile layouts, keyboard controls, empty states and retry handling for failed data downloads.
- The saved-view service uses managed ChatGPT sign-in and per-user R2 storage. Users can save, reopen, rename and delete presets. Identity comes from the hosting gateway. The service scopes every read and write to that user. [Account implementation and deployment](accounts/README.md)
- Seven AI-authored reading notes cover the entire network and each individual outlet. The notes were written during development using SQL evidence. The build helper checks each numerical or ranking claim and ties the note set to the data version. “See supporting figures” shows the amounts and percentage. Other selections show a calculated item insight. This approach keeps model latency, per-request costs and API keys out of the public app.

## Rebuild from the original workbook

Use Python 3.11+. Create a virtual environment if desired. From the project root:

```sh
python -m pip install -r requirements.txt
python pipeline/build.py "/path/to/data.xlsx" --database sales.sqlite
python pipeline/notes.py sales.sqlite
python pipeline/verify.py sales.sqlite
```

The original workbook is provided separately by the assessment team. The importer accepts Excel datetimes and day-first timestamp strings. Invalid rows stop the import with their row number. The note assertions and full-data reconciliation use this assessment snapshot. Review them when replacing the data. Commit the generated files in `public/data/` when refreshing the dashboard. The source workbook and local database are excluded from Git.

## Verification

```sh
npm test
python -m unittest discover -s pipeline
npm run build
npm run test:browser
```

The browser suite uses Playwright with Google Chrome by default. Install Chrome or set `CHROME_CHANNEL=msedge` for Microsoft Edge. Run the build before the local browser suite. Set `DASHBOARD_URL` to run the same checks against a deployed URL.

The importer tests generate small workbooks covering repeated items, mixed-category bills, fractional prices, invalid quantities and conflicting order metadata. Snapshot tests compare all daily, outlet and item totals. Independent SQL reconciliation checks date boundaries, combined filters, item breakdowns and an empty result. Browser tests check the exported CSV against those SQL totals, reload and back navigation, responsive width, sorting, pagination and keyboard use. Account tests exercise guest access and two simulated identities with separate presets. The production guest page and identity-provider redirect were checked without a signed-in browser session.

## Measured performance

A fresh Chrome 158 session on revision 5fb2e9d on Windows, at 1440 × 1000, measured the public GitHub Pages deployment on an unthrottled network. The overview, chart and reading note were visible in **2.06 s**. The initial view transferred **307 KiB** and loaded **zero monthly detail files**. Applying the first full-year outlet filter took **1.88 s**, including fetching detail. Adding a second outlet from the session cache took **147 ms**. These are single-run observations and depend on the device, network and CDN.

Reproduce the measurement with `node scripts/measure.mjs https://samaym27.github.io/burger-town-analytics/`. The script opens a fresh browser context and waits for the expected filtered order count.

## Deployment

The repository uses GitHub Actions to install locked dependencies, run the importer and analytics tests, build with Vite, run browser checks, and deploy the tested output to GitHub Pages on pushes to main. For a fork, select GitHub Actions as the Pages publishing source. The accounts service deploys independently as a Worker with a private R2 binding. Source and setup are included under `accounts/`.
