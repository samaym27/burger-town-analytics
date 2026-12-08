export type Measure = [string, number, number, number];
export interface Result {
  sales: number;
  units: number;
  lines: number;
  orders: number;
  days: Measure[];
  outlets: Measure[];
  items: Measure[];
}
export interface Manifest {
  outlet: string[];
  kind: string[];
  category: string[];
  settlement: string[];
  item: string[];
  brand: string[];
  itemCategory: number[];
  first: string;
  last: string;
  overview: Result;
  months: Record<string, string>;
}
export interface Filters {
  from: string;
  to: string;
  outlet: string[];
  kind: string[];
  settlement: string[];
  category: string;
}
export type Facet = "outlet" | "kind" | "settlement";
export const facets: Facet[] = ["outlet", "kind", "settlement"];
export type Chunk = { facts: number[][]; counts: number[][] };
export const defaults = (m: Manifest): Filters => ({
  from: m.first,
  to: m.last,
  outlet: [],
  kind: [],
  settlement: [],
  category: "",
});
export const whole = (f: Filters, m: Manifest) =>
  f.from === m.first &&
  f.to === m.last &&
  facets.every((k) => !f[k].length) &&
  !f.category;
export function decode(q: URLSearchParams, m: Manifest): Filters {
  const f = defaults(m);
  for (const k of facets) f[k] = m[k].filter((v) => q.getAll(k).includes(v));
  const cat = q.get("category") || "";
  if (m.category.includes(cat)) f.category = cat;
  for (const k of ["from", "to"] as const) {
    const v = q.get(k) || "";
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      v >= m.first &&
      v <= m.last &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v
    )
      f[k] = v;
  }
  if (f.from > f.to) {
    f.from = m.first;
    f.to = m.last;
  }
  return f;
}
export function encode(f: Filters, m: Manifest) {
  const q = new URLSearchParams();
  if (f.from !== m.first) q.set("from", f.from);
  if (f.to !== m.last) q.set("to", f.to);
  if (f.category) q.set("category", f.category);
  for (const k of facets) for (const v of f[k]) q.append(k, v);
  return q;
}
export const needed = (m: Manifest, f: Filters) =>
  Object.keys(m.months).filter(
    (month) => month >= f.from.slice(0, 7) && month <= f.to.slice(0, 7),
  );
export function summarize(
  m: Manifest,
  f: Filters,
  parts: [string, Chunk][],
): Result {
  const mapped = facets.map((k) => new Set(f[k].map((v) => m[k].indexOf(v))));
  const cat = f.category ? m.category.indexOf(f.category) : -1;
  let sales = 0,
    units = 0,
    lines = 0,
    orders = 0;
  const days = new Map<string, Measure>(),
    outlets = new Map<string, Measure>(),
    items = new Map<string, Measure>();
  function add(
    bucket: Map<string, Measure>,
    key: string,
    s: number,
    u: number,
    n: number,
  ) {
    let row = bucket.get(key);
    if (!row) {
      row = [key, 0, 0, 0];
      bucket.set(key, row);
    }
    row[1] += s;
    row[2] += u;
    row[3] += n;
  }
  for (const [month, part] of parts) {
    const lo = month === f.from.slice(0, 7) ? Number(f.from.slice(-2)) : 1;
    const hi = month === f.to.slice(0, 7) ? Number(f.to.slice(-2)) : 31;
    const ok = (d: number, o: number, k: number, p: number) =>
      d >= lo &&
      d <= hi &&
      (!mapped[0].size || mapped[0].has(o)) &&
      (!mapped[1].size || mapped[1].has(k)) &&
      (!mapped[2].size || mapped[2].has(p));
    for (const [d, o, k, p, i, s, u, n] of part.facts) {
      if (!ok(d, o, k, p) || (cat >= 0 && m.itemCategory[i] !== cat)) continue;
      sales += s;
      units += u;
      lines += n;
      add(days, month + "-" + String(d).padStart(2, "0"), s, u, n);
      add(outlets, m.outlet[o], s, u, n);
      add(items, m.item[i], s, u, n);
    }
    for (const [d, o, k, p, c, n] of part.counts)
      if (c === cat && ok(d, o, k, p)) orders += n;
  }
  return {
    sales,
    units,
    lines,
    orders,
    days: [...days.values()].sort((a, b) => a[0].localeCompare(b[0])),
    outlets: [...outlets.values()],
    items: [...items.values()],
  };
}
export const number = (n: number) => n.toLocaleString("en-IN");
export const cash = (paise: number, dec = 0) =>
  "₹" +
  (paise / 100).toLocaleString("en-IN", {
    maximumFractionDigits: dec,
    minimumFractionDigits: dec,
  });
export function compact(p: number) {
  const r = p / 100;
  if (r >= 1e7) return "₹" + (r / 1e7).toFixed(2) + " Cr";
  if (r >= 1e5) return "₹" + (r / 1e5).toFixed(1) + " L";
  if (r >= 1e3) return "₹" + (r / 1e3).toFixed(1) + "k";
  return cash(p);
}
export const dateText = (s: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(s + "T00:00:00Z"));
export function csv(items: Measure[], m: Manifest, total: number) {
  const cell = (v: string) =>
    '"' + (/^[=+@\-\t\r]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"';
  return [
    "Item,Category,Sales (INR),Units,Line items,Sales share (%)",
    ...items.map(([name, s, u, n]) =>
      [
        cell(name),
        cell(m.category[m.itemCategory[m.item.indexOf(name)]]),
        (s / 100).toFixed(2),
        u,
        n,
        total ? ((s / total) * 100).toFixed(2) : 0,
      ].join(","),
    ),
  ].join("\r\n");
}
