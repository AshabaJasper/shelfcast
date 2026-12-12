import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { score, plan, type Week } from "../src/metrics.ts";
const groups: Record<string, Week[]> = JSON.parse(
  readFileSync("src/forecast.json", "utf8"),
);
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
test("zero baseline error has no relative gain", () =>
  assert.equal(
    score([{ ...groups.BAG[0], naive: 7, actual: 7 }]).change,
    null,
  ));
test("planning accounts for every unit", () => {
  for (const w of groups.MUG) {
    const { short, left } = plan(w, w.pred);
    assert.equal(w.pred - left + short, w.actual);
    assert.equal(short * left, 0);
  }
  assert.throws(() => plan(groups.MUG[0], -1));
});
test("includes both wins and losses against persistence", () => {
  const changes = Object.values(groups).map((g) => score(g).change!);
  assert.ok(Math.min(...changes) < 0 && Math.max(...changes) > 0);
});

test("the documented winners and band counts match the published predictions", () => {
  const winners = Object.keys(groups).filter(
    (k) => score(groups[k]).model < score(groups[k]).baseline,
  );
  assert.deepEqual(winners.sort(), ["BAG", "CLOCK", "MUG"]);
  assert.equal(score(groups.CANDLE).inside, 14);
  assert.equal(score(groups.JAR).inside, 24);
});
