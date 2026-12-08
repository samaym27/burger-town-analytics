import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  LayoutDashboard,
  Utensils,
  Bookmark,
  ChevronRight,
  Download,
  Store,
  IndianRupee,
  ReceiptText,
  ShoppingBasket,
  Layers,
  ShoppingBag,
  ChartNoAxesCombined,
  Database,
} from "lucide-react";
import "@fontsource-variable/inter/wght.css";
import "./style.css";
import FilterBar from "./Filters";
import Menu from "./Menu";
import Insight from "./Insight";
import {
  cash,
  csv,
  dateText,
  decode,
  encode,
  number,
  whole,
  type Filters,
  type Manifest,
  type Result,
} from "./analytics";
const Charts = lazy(() => import("./Charts"));
const SavedViews = lazy(() => import("./SavedViews"));
function Dashboard({ m }: { m: Manifest }) {
  const [f, setF] = useState(() =>
    decode(new URLSearchParams(location.search), m),
  );
  const [r, setR] = useState<Result | null>(() =>
    whole(f, m) ? m.overview : null,
  );
  const [error, setError] = useState(""),
    [retry, reload] = useState(0),
    [tab, setTab] = useState(location.hash === "#menu" ? "menu" : "overview");
  const worker = useRef<Worker | null>(null),
    seq = useRef(0);
  useEffect(() => {
    const back = () => setF(decode(new URLSearchParams(location.search), m));
    const hash = () => setTab(location.hash === "#menu" ? "menu" : "overview");
    window.addEventListener("popstate", back);
    window.addEventListener("hashchange", hash);
    return () => {
      window.removeEventListener("popstate", back);
      window.removeEventListener("hashchange", hash);
      worker.current?.terminate();
    };
  }, [m]);
  useEffect(() => {
    const id = ++seq.current;
    setError("");
    if (whole(f, m)) {
      setR(m.overview);
      return;
    }
    setR(null);
    if (!worker.current)
      worker.current = new Worker(
        new URL("./aggregate.worker.ts", import.meta.url),
        { type: "module" },
      );
    worker.current.onmessage = (e) => {
      if (e.data.id !== seq.current) return;
      if (e.data.error) setError(e.data.error);
      else setR(e.data.result);
    };
    worker.current.onerror = () => {
      setError("Could not load the analytics worker. Please retry.");
      worker.current?.terminate();
      worker.current = null;
    };
    worker.current.postMessage({
      id,
      manifest: m,
      filters: f,
      base: new URL("data/", document.baseURI).href,
    });
  }, [m, f, retry]);
  function change(next: Filters) {
    const q = encode(next, m).toString();
    history.pushState(
      null,
      "",
      location.pathname + (q ? "?" + q : "") + location.hash,
    );
    setR(null);
    setF(next);
  }
  function download() {
    if (!r) return;
    const blob = new Blob(
      [
        "\uFEFF",
        csv(
          [...r.items].sort((a, b) => b[1] - a[1]),
          m,
          r.sales,
        ),
      ],
      { type: "text/csv;charset=utf-8" },
    );
    const u = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = u;
    a.download = "burger-town-menu-" + f.from + "_" + f.to + ".csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
  }
  const stats = r
    ? ([
        [IndianRupee, "Total sales", cash(r.sales), "Line revenue"],
        [ReceiptText, "Orders", number(r.orders), "Distinct bills"],
        [
          ShoppingBag,
          f.category
            ? "Category sales per matching order"
            : "Average order value",
          r.orders ? cash(r.sales / r.orders, 2) : "—",
          f.category ? "Per matching bill" : "Sales per bill",
        ],
        [ShoppingBasket, "Units sold", number(r.units), "Total quantity"],
        [Layers, "Line items", number(r.lines), "Matching records"],
      ] as const)
    : [];
  const onPages = location.hostname === "samaym27.github.io";
  const accountQuery = new URLSearchParams({
    account: "1",
    view: encode(f, m).toString(),
  });
  if (onPages) accountQuery.set("site", "pages");
  const bookmark =
    (onPages ? "https://burger-town-analytics.vercel.app/" : "./") +
    "?" +
    accountQuery;
  return (
    <div className="app">
      <a className="skip" href="#overview">
        Skip to report
      </a>
      <aside className="sidebar">
        <a className="brand" href="./">
          <img src="./favicon.svg" alt="" />
          <span>
            Burger Town<small>Sales analytics</small>
          </span>
        </a>
        <nav aria-label="Report navigation">
          <a className={tab === "overview" ? "on" : ""} href="#overview">
            <LayoutDashboard />
            Overview
          </a>
          <a className={tab === "menu" ? "on" : ""} href="#menu">
            <Utensils />
            Menu items
          </a>
          <a href={bookmark}>
            <Bookmark />
            Saved views
          </a>
        </nav>
        <div className="side-foot">
          <Database size={17} />
          <span>
            Reporting dataset
            <small>
              {m.last.slice(0, 4)} edition · {m.outlet.length} outlets
            </small>
          </span>
        </div>
      </aside>
      <main id="overview">
        <div className="topbar">
          <div>
            <ChartNoAxesCombined size={17} />
            <span>Analytics</span>
            <ChevronRight size={13} />
            <b>Sales overview</b>
          </div>
          <a href={bookmark}>
            <Bookmark size={15} />
            Save view
          </a>
        </div>
        <div className="content">
          <header className="intro">
            <div>
              <h1>Sales overview</h1>
              <p>Sales, orders and menu performance across Bengaluru.</p>
            </div>
            <button
              className="primary"
              disabled={!r || !r.lines}
              onClick={download}
            >
              <Download size={16} />
              Export CSV
            </button>
          </header>
          <FilterBar m={m} f={f} change={change} />
          <div aria-live="polite" role="status" className={r ? "sr" : "load"}>
            {error ? (
              <>
                {error}{" "}
                <button onClick={() => reload((n) => n + 1)}>Retry</button>
              </>
            ) : r ? (
              "Report ready. " + number(r.lines) + " matching line items."
            ) : (
              "Loading sales for this selection…"
            )}
          </div>
          {r && (
            <>
              <section className="stats" aria-label="Key metrics">
                {stats.map(([Icon, label, value, sub]) => (
                  <article key={label}>
                    <div className="metric-name">
                      <Icon size={16} />
                      {label}
                    </div>
                    <strong>{value}</strong>
                    <small>{sub}</small>
                  </article>
                ))}
              </section>
              {r.lines === 0 ? (
                <div className="card empty">
                  <Store />
                  <h2>No sales match these filters</h2>
                  <p>Try another date range, outlet or order type.</p>
                </div>
              ) : (
                <>
                  <Suspense
                    fallback={<div className="load">Loading chart…</div>}
                  >
                    <Charts r={r} f={f} />
                  </Suspense>
                  <Insight m={m} f={f} r={r} />
                </>
              )}
              <Menu r={r} m={m} />
            </>
          )}
          <footer className="footnote">
            Burger Town · Sales analytics
            <span>
              {dateText(m.first)} – {dateText(m.last)}
            </span>
          </footer>
        </div>
      </main>
    </div>
  );
}
function App() {
  const [m, setM] = useState<Manifest | null>(null),
    [error, setError] = useState(false);
  useEffect(() => {
    fetch("./data/manifest.json", { cache: "no-cache" })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setM)
      .catch(() => setError(true));
  }, []);
  return m ? (
    new URLSearchParams(location.search).get("account") === "1" ? (
      <Suspense fallback={<main className="boot">Loading saved views…</main>}>
        <SavedViews m={m} />
      </Suspense>
    ) : (
      <Dashboard m={m} />
    )
  ) : (
    <main className="boot">
      {error ? (
        <>
          <h1>Sales data is unavailable</h1>
          <button onClick={() => location.reload()}>Try again</button>
        </>
      ) : (
        "Loading Burger Town sales…"
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
