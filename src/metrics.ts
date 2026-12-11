export interface Week {
  week: string;
  actual: number;
  pred: number;
  naive: number;
  low: number;
  high: number;
}
export function score(rows: Week[]) {
  if (!rows.length) throw Error("Select at least one week");
  function mae(k: "pred" | "naive") {
    return (
      rows.reduce((sum, w) => sum + Math.abs(w.actual - w[k]), 0) / rows.length
    );
  }
  const model = mae("pred"),
    baseline = mae("naive");
  const inside = rows.filter(
    (w) => w.actual >= w.low && w.actual <= w.high,
  ).length;
  return {
    model,
    baseline,
    change: baseline === 0 ? null : model / baseline - 1,
    inside,
  };
}
export function plan(week: Week, quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 0)
    throw Error("Stock must be a non-negative integer");
  return {
    short: Math.max(0, week.actual - quantity),
    left: Math.max(0, quantity - week.actual),
  };
}
