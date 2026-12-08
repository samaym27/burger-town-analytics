import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  decode,
  encode,
  defaults,
  summarize,
  csv,
  type Manifest,
  type Chunk,
} from "../src/analytics";
const read = (s: string) =>
  JSON.parse(readFileSync("public/data/" + s, "utf8"));
const m: Manifest = read("manifest.json");
const chunks = Object.entries(m.months).map(
  ([k, v]) => [k, read(v)] as [string, Chunk],
);
test("all daily aggregates reproduce the shipped snapshot and every breakdown", () => {
  const r = summarize(m, defaults(m), chunks);
  for (const k of ["orders", "units", "lines", "sales"] as const)
    assert.equal(r[k], m.overview[k]);
  for (const k of ["items", "outlets", "days"] as const)
    assert.deepEqual(r[k].sort(), [...m.overview[k]].sort());
});
test("multi-select links round-trip and invalid dates fall back", () => {
  const f = {
    ...defaults(m),
    outlet: [m.outlet[0], m.outlet[1]],
    category: m.category[2],
  };
  assert.deepEqual(decode(encode(f, m), m), f);
  assert.equal(
    decode(new URLSearchParams("from=2026-02-31&outlet=unknown"), m).from,
    m.first,
  );
});
test("a bill containing multiple categories counts once overall and once in each category", () => {
  const fake = {
    ...m,
    item: ["Rice", "Cola"],
    itemCategory: [0, 1],
    category: ["Bowls", "Drinks"],
  };
  const part: Chunk = {
    facts: [
      [17, 0, 0, 0, 0, 6000, 2, 1],
      [17, 0, 0, 0, 1, 2000, 1, 1],
    ],
    counts: [
      [17, 0, 0, 0, -1, 1],
      [17, 0, 0, 0, 0, 1],
      [17, 0, 0, 0, 1, 1],
    ],
  };
  const calc = (category: string) =>
    summarize(fake, { ...defaults(fake), category }, [["2025-06", part]]);
  assert.equal(calc("").orders, 1);
  assert.equal(calc("Bowls").orders, 1);
  assert.equal(calc("Bowls").sales, 6000);
  assert.equal(calc("Drinks").sales, 2000);
});
test("CSV export includes all revenue shares with escaped labels", () => {
  const fake = {
    ...m,
    item: ['Rice, "large"'],
    itemCategory: [0],
    category: ["Bowls"],
  };
  assert.match(
    csv([['Rice, "large"', 12345, 2, 1]], fake, 12345),
    /"Rice, ""large""","Bowls",123.45,2,1,100.00/,
  );
});
