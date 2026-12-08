import { useState } from "react";
import { CalendarDays, SlidersHorizontal, RotateCcw, X } from "lucide-react";
import {
  dateText,
  defaults,
  facets,
  whole,
  type Facet,
  type Filters,
  type Manifest,
} from "./analytics";
const names: Record<Facet, string> = {
  outlet: "Outlet",
  kind: "Order type",
  settlement: "Settlement",
};
export default function FilterBar({
  m,
  f,
  change,
}: {
  m: Manifest;
  f: Filters;
  change: (f: Filters) => void;
}) {
  const [open, setOpen] = useState<"date" | "filters" | null>(null);
  const [draft, setDraft] = useState(f);
  const toggle = (v: "date" | "filters") => {
    setDraft(f);
    setOpen(open === v ? null : v);
  };
  const active =
    facets.reduce((a, k) => a + f[k].length, 0) + Number(!!f.category);
  function range(n: number) {
    const start = new Date(m.last + "T00:00:00Z");
    start.setUTCDate(start.getUTCDate() - n + 1);
    setDraft({
      ...draft,
      from:
        start.toISOString().slice(0, 10) < m.first
          ? m.first
          : start.toISOString().slice(0, 10),
      to: m.last,
    });
  }
  return (
    <section
      className="filters"
      aria-label="Dashboard filters"
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(null);
      }}
    >
      <div className="filter-buttons">
        <button
          className={"outline " + (open === "date" ? "selected" : "")}
          aria-expanded={open === "date"}
          onClick={() => toggle("date")}
        >
          <CalendarDays size={16} />
          {dateText(f.from)} – {dateText(f.to)}
        </button>
        <button
          className={"outline " + (open === "filters" ? "selected" : "")}
          aria-expanded={open === "filters"}
          onClick={() => toggle("filters")}
        >
          <SlidersHorizontal size={16} />
          Filters{active > 0 && <b className="counter">{active}</b>}
        </button>
        {!whole(f, m) && (
          <button
            className="flat"
            onClick={() => {
              change(defaults(m));
              setOpen(null);
            }}
          >
            <RotateCcw size={14} />
            Reset
          </button>
        )}
      </div>
      {open && (
        <form
          className="filter-panel"
          onSubmit={(e) => {
            e.preventDefault();
            change(draft);
            setOpen(null);
          }}
        >
          <div className="panel-title">
            <strong>{open === "date" ? "Date range" : "Filter sales"}</strong>
            <button
              type="button"
              className="icon"
              aria-label="Close filters"
              onClick={() => setOpen(null)}
            >
              <X size={16} />
            </button>
          </div>
          {open === "date" ? (
            <>
              <div className="pills">
                {[7, 30, 90].map((n) => (
                  <button type="button" key={n} onClick={() => range(n)}>
                    Last {n} days
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, from: m.first, to: m.last })
                  }
                >
                  Full period
                </button>
              </div>
              <div className="date-fields">
                {(["from", "to"] as const).map((k) => (
                  <label key={k}>
                    {k === "from" ? "Start date" : "End date"}
                    <input
                      required
                      type="date"
                      value={draft[k]}
                      min={k === "to" ? draft.from : m.first}
                      max={k === "from" ? draft.to : m.last}
                      onChange={(e) =>
                        setDraft({ ...draft, [k]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="facet-grid">
                {facets.map((k) => (
                  <fieldset key={k}>
                    <legend>{names[k]}</legend>
                    {m[k].map((v) => (
                      <label key={v}>
                        <input
                          type="checkbox"
                          checked={draft[k].includes(v)}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              [k]: e.target.checked
                                ? [...draft[k], v]
                                : draft[k].filter((s) => s !== v),
                            })
                          }
                        />
                        {v}
                      </label>
                    ))}
                  </fieldset>
                ))}
              </div>
              <label className="category">
                Menu category
                <select
                  value={draft.category}
                  onChange={(e) =>
                    setDraft({ ...draft, category: e.target.value })
                  }
                >
                  <option value="">All categories</option>
                  {m.category.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button className="primary apply" type="submit">
            Apply {open === "date" ? "dates" : "filters"}
          </button>
        </form>
      )}
      {active > 0 && (
        <div className="chips">
          {[
            ...facets.flatMap((k) => f[k].map((v) => ({ k, v }))),
            ...(f.category ? [{ k: "category" as const, v: f.category }] : []),
          ].map(({ k, v }) => (
            <button
              key={k + v}
              aria-label={"Remove " + v}
              onClick={() =>
                change({
                  ...f,
                  [k]: k === "category" ? "" : f[k].filter((x) => x !== v),
                })
              }
            >
              {v}
              <X size={12} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
