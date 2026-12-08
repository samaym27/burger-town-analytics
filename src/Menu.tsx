import { useState } from "react";
import { ArrowDownUp, ChevronLeft, ChevronRight } from "lucide-react";
import {
  cash,
  number,
  type Result,
  type Manifest,
  type Measure,
} from "./analytics";
export default function Menu({ r, m }: { r: Result; m: Manifest }) {
  const [sort, setSort] = useState<1 | 2 | 3>(1),
    [asc, setAsc] = useState(false),
    [page, setPage] = useState(0);
  const rows = [...r.items].sort(
    (a, b) => (asc ? 1 : -1) * (a[sort] - b[sort]) || a[0].localeCompare(b[0]),
  );
  const last = Math.max(0, Math.ceil(rows.length / 8) - 1),
    p = Math.min(page, last);
  function header(k: 1 | 2 | 3, label: string) {
    return (
      <th aria-sort={sort === k ? (asc ? "ascending" : "descending") : "none"}>
        <button
          onClick={() => {
            setAsc(sort === k ? !asc : false);
            setSort(k);
            setPage(0);
          }}
        >
          {label}
          <ArrowDownUp size={12} />
        </button>
      </th>
    );
  }
  function row([name, s, u, n]: Measure) {
    return (
      <tr key={name}>
        <td>
          {name}
          <small>{m.category[m.itemCategory[m.item.indexOf(name)]]}</small>
        </td>
        <td>{cash(s)}</td>
        <td>{number(u)}</td>
        <td>{number(n)}</td>
        <td>{r.sales ? ((100 * s) / r.sales).toFixed(1) : "0.0"}%</td>
      </tr>
    );
  }
  return (
    <section id="menu" className="card menu">
      <div className="card-head">
        <div>
          <h2>Menu performance</h2>
          <p>Revenue and volume across {rows.length} matching items</p>
        </div>
      </div>
      <div className="scroll-table">
        <table>
          <thead>
            <tr>
              <th>Menu item</th>
              {header(1, "Sales")}
              {header(2, "Units")}
              {header(3, "Line items")}
              <th>Sales share</th>
            </tr>
          </thead>
          <tbody>{rows.slice(p * 8, p * 8 + 8).map(row)}</tbody>
        </table>
      </div>
      <div className="pager">
        <span>
          {rows.length ? p * 8 + 1 : 0}–{Math.min(p * 8 + 8, rows.length)} of{" "}
          {rows.length} items
        </span>
        <div>
          <button
            className="icon"
            disabled={p === 0}
            aria-label="Previous menu page"
            onClick={() => setPage(p - 1)}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="icon"
            disabled={p >= last}
            aria-label="Next menu page"
            onClick={() => setPage(p + 1)}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
