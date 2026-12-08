import { useState, useEffect } from "react";
import { Sparkles } from "lucide-react";
import {
  cash,
  dateText,
  facets,
  type Result,
  type Filters,
  type Manifest,
} from "./analytics";
type Note = {
  topic: string;
  text: string;
  label: string;
  value: number;
  base: number;
  baseLabel: string;
};
type Notes = { version: string[]; notes: Record<string, Note> };
export default function Insight({
  r,
  f,
  m,
}: {
  r: Result;
  f: Filters;
  m: Manifest;
}) {
  const [notes, setNotes] = useState<Notes | null>(null);
  useEffect(() => {
    let active = true;
    fetch("./data/notes.json", { cache: "no-cache" })
      .then((v) => (v.ok ? v.json() : null))
      .then((v) => {
        if (active) setNotes(v);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  if (!r.lines) return null;
  const supported =
    f.from === m.first &&
    f.to === m.last &&
    !f.category &&
    !f.kind.length &&
    !f.settlement.length &&
    f.outlet.length <= 1 &&
    JSON.stringify(notes?.version) === JSON.stringify(Object.values(m.months));
  const n = supported ? notes?.notes[f.outlet[0] || "All outlets"] : null;
  const item = [...r.items].sort((a, b) => b[1] - a[1])[0];
  const share = n ? (n.value / n.base) * 100 : (item[1] / (r.sales || 1)) * 100;
  return (
    <aside id="insight" className="insight">
      <span className="insight-icon">
        <Sparkles size={20} />
      </span>
      <div>
        <div className="insight-title">
          {n ? "AI reading note" : "Selection insight"}
        </div>
        <p>
          {n
            ? n.text
            : item[0] +
              " leads this selection with " +
              share.toFixed(1) +
              "% of sales."}
        </p>
        <details>
          <summary>See supporting figures</summary>
          <p>
            {n ? n.label : item[0]} · {cash(n ? n.value : item[1])} /{" "}
            {cash(n ? n.base : r.sales)}{" "}
            {n ? n.baseLabel.toLowerCase() : "matching sales"} (
            {share.toFixed(1)}%).
          </p>
          <p>
            {f.outlet.join(", ") || "All outlets"} · {dateText(f.from)} –{" "}
            {dateText(f.to)}
            {facets.some((k) => f[k].length) || f.category
              ? " · Current filters applied"
              : ""}
          </p>
          <a href={location.href.split("#")[0] + "#overview"}>Open this view</a>
        </details>
      </div>
    </aside>
  );
}
