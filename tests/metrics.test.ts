import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  METHODS,
  axis,
  isDrag,
  parseStock,
  plan,
  ranked,
  type GroupKey,
  type Method,
  type Report,
  type Week,
} from "../src/metrics.ts";

const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const groups: Record<GroupKey, Week[]> = read("src/forecast.json");
const report: Report = read("src/report.json");
const keys = Object.keys(groups) as GroupKey[];
const miss = (rows: Week[], k: Method) =>
  rows.reduce((sum, w) => sum + Math.abs(w.actual - w[k]), 0) / rows.length;

test("24 ordered Monday holdouts per series, no negative intervals", () => {
  for (const rows of Object.values(groups)) {
    assert.equal(rows.length, 24);
    rows.forEach((w, i) => {
      assert.ok(w.low >= 0 && w.low <= w.pred && w.pred <= w.high);
      if (i > 0) {
        assert.equal(w.naive, rows[i - 1].actual);
        assert.equal(
          Date.parse(w.week) - Date.parse(rows[i - 1].week),
          604800000,
        );
      }
    });
  }
});

test("the report agrees with misses recomputed from the weekly forecasts", () => {
  let wins = 0;
  for (const k of keys) {
    const g = report.groups[k];
    for (const m of Object.keys(METHODS) as Method[])
      assert.ok(Math.abs(g.miss[m] - miss(groups[k], m)) < 0.001);
    const change = miss(groups[k], "pred") / miss(groups[k], "naive") - 1;
    assert.ok(Math.abs(g.tests.naive.change - change) < 0.0001);
    if (change < 0) wins++;
    const inside = groups[k].filter(
      (w) => w.actual >= w.low && w.actual <= w.high,
    ).length;
    assert.equal(g.range.inside, inside);
  }
  assert.equal(report.counts.winsVsLastWeek, wins);
});

test("the three guided steps still show what their text claims", () => {
  const { BAG, LIGHT, JAR } = report.groups;
  assert.ok(BAG.tests.naive.modelWins && BAG.tests.naive.beyondChance);
  assert.ok(!LIGHT.tests.best.modelWins);
  assert.equal(LIGHT.bestRule, "average");
  assert.equal(JAR.range.verdict, "too wide");
  assert.equal(JAR.range.inside, JAR.range.weeks);
});

test("scoreboard runs from the model's best result to its worst", () => {
  const order = ranked(report.groups);
  assert.equal(order.length, 8);
  const changes = order.map((k) => report.groups[k].tests.naive.change);
  assert.deepEqual(changes, [...changes].sort((a, b) => a - b));
});

test("the stock check accounts for every unit", () => {
  for (const w of groups.MUG) {
    const { short, left } = plan(w, w.pred);
    assert.equal(w.pred - left + short, w.actual);
    assert.equal(short * left, 0);
  }
  assert.throws(() => plan(groups.MUG[0], -1));
});

test("typed stock accepts whole numbers in range and rejects the rest", () => {
  assert.equal(parseStock("12,500", 20000), 12500);
  assert.equal(parseStock("0", 10), 0);
  for (const bad of ["", "-1", "1.5", "abc", "20001"])
    assert.equal(parseStock(bad, 20000), null);
});

test("a resting finger is not a drag, real sideways travel is", () => {
  for (const wobble of [0, 3, -3, 7, -7]) assert.equal(isDrag("touch", 100, 100 + wobble), false);
  for (const travel of [8, -8, 40, -40]) assert.equal(isDrag("touch", 100, 100 + travel), true);
  // A mouse hover and a pen preview from the first move.
  assert.equal(isDrag("mouse", 100, 100), true);
  assert.equal(isDrag("pen", 100, 101), true);
});

test("chart axes hold every value", () => {
  for (const k of keys) {
    const top = Math.max(...groups[k].flatMap((w) => [w.actual, w.high]));
    const ticks = axis(groups[k]);
    assert.equal(ticks.length, 5);
    assert.ok(ticks[4] >= top && ticks[4] < top * 1.6);
  }
});
