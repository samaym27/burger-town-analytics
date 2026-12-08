import { useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  cash,
  compact,
  dateText,
  type Result,
  type Filters,
} from "./analytics";
export default function Charts({ r, f }: { r: Result; f: Filters }) {
  const [interval, setInterval] = useState<"Month" | "Week" | "Day">("Month");
  const points = useMemo(() => {
    const bounds = new Map<string, [string, string]>();
    const sums = new Map<string, number>(),
      days = new Map(r.days.map((v) => [v[0], v[1]]));
    for (
      let dt = new Date(f.from + "T00:00:00Z");
      dt <= new Date(f.to + "T00:00:00Z");
      dt.setUTCDate(dt.getUTCDate() + 1)
    ) {
      const day = dt.toISOString().slice(0, 10),
        week = new Date(dt);
      week.setUTCDate(week.getUTCDate() - ((week.getUTCDay() + 6) % 7));
      const key =
        interval === "Month"
          ? day.slice(0, 7) + "-01"
          : interval === "Week"
            ? week.toISOString().slice(0, 10)
            : day;
      sums.set(key, (sums.get(key) || 0) + (days.get(day) || 0));
      bounds.set(key, [bounds.get(key)?.[0] || day, day]);
    }
    return [...sums].map(([day, value]) => ({
      day,
      value,
      range: bounds.get(day)!,
    }));
  }, [r, f.from, f.to, interval]);
  function periodLabel(key: string) {
    const range = points.find((p) => p.day === key)?.range;
    if (!range) return key;
    return range[0] === range[1]
      ? dateText(range[0])
      : dateText(range[0]) + " – " + dateText(range[1]);
  }
  const outlets = [...r.outlets].sort((a, b) => b[1] - a[1]);
  return (
    <div className="charts">
      <section className="card trend" aria-label="Revenue trend">
        <div className="card-head">
          <div>
            <h2>Revenue trend</h2>
            <p>Sales by {interval.toLowerCase()} · INR</p>
          </div>
          <select
            aria-label="Trend interval"
            value={interval}
            onChange={(e) => setInterval(e.target.value as typeof interval)}
          >
            {["Day", "Week", "Month"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="plot">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={points}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--leaf)" stopOpacity=".28" />
                  <stop
                    offset="100%"
                    stopColor="var(--leaf)"
                    stopOpacity=".03"
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="3 5"
              />
              <XAxis
                dataKey="day"
                tickFormatter={(s) =>
                  new Intl.DateTimeFormat(
                    "en-GB",
                    interval === "Month"
                      ? { month: "short", year: "2-digit", timeZone: "UTC" }
                      : { day: "numeric", month: "short", timeZone: "UTC" },
                  ).format(new Date(s))
                }
                minTickGap={22}
                tickMargin={10}
                tick={{ fontSize: 11, fill: "var(--muted)" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(v) =>
                  compact(v)
                    .replace(/\.0(?= )/, "")
                    .replaceAll(" ", "")
                }
                tick={{ fontSize: 10, fill: "var(--muted)" }}
                axisLine={false}
                tickLine={false}
                width={55}
              />
              <Tooltip
                labelFormatter={(s) => periodLabel(String(s))}
                formatter={(v) => [cash(Number(v)), "Sales"]}
              />
              <Area
                type="linear"
                dataKey="value"
                isAnimationActive={false}
                stroke="var(--leaf)"
                strokeWidth={2.8}
                activeDot={{
                  fill: "var(--leaf)",
                  stroke: "white",
                  strokeWidth: 2,
                }}
                fill="url(#fill)"
                dot={points.length === 1}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        {interval !== "Day" && (
          <p className="range-note">
            First and last periods include only the selected dates.
          </p>
        )}
        <details className="chart-data">
          <summary>View trend data</summary>
          <div>
            {points.map((p) => (
              <p key={p.day}>
                <span>{periodLabel(p.day)}</span>
                <b>{cash(p.value)}</b>
              </p>
            ))}
          </div>
        </details>
      </section>
      <section className="card outlet">
        <div className="card-head">
          <div>
            <h2>Outlet performance</h2>
            <p>Ranked by sales · INR</p>
          </div>
        </div>
        <ol>
          {outlets.map(([name, v], i) => (
            <li key={name}>
              <div>
                <span>{name}</span>
                <b title={cash(v)}>{compact(v)}</b>
              </div>
              <div className="bar-track">
                <i
                  style={{
                    width: (v / (outlets[0][1] || 1)) * 100 + "%",
                    background: i === 0 ? "var(--red-dark)" : "var(--bar)",
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
