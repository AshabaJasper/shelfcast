import type report from "./report.json";

export interface Week {
  week: string;
  actual: number;
  pred: number;
  naive: number;
  average: number;
  smooth: number;
  low: number;
  high: number;
}
export type Report = typeof report;
export type GroupKey = keyof Report["groups"];
export type Rival = "naive" | "best";
export type Method = "pred" | "naive" | "average" | "smooth";

export const NAMES: Record<GroupKey, string> = {
  BAG: "Bags",
  MUG: "Mugs",
  CLOCK: "Clocks",
  CANDLE: "Candles",
  BOX: "Boxes",
  HEART: "Hearts",
  JAR: "Jars",
  LIGHT: "Lights",
};
export const METHODS: Record<Method, string> = {
  pred: "Model",
  naive: "Same as last week",
  average: "4-week average",
  smooth: "Smoothed average",
};

export const units = (n: number) =>
  n.toLocaleString("en-GB", { maximumFractionDigits: 0 });
export const share = (x: number) => `${(Math.abs(x) * 100).toFixed(1)}%`;
export const day = (iso: string, long = false) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: long ? "long" : "short",
    timeZone: "UTC",
  });
export const list = (names: string[]) =>
  names.length < 2
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * A finger that rests on the screen still wobbles by a few pixels, so on touch only real
 * sideways travel counts as a drag. A mouse or pen is deliberate from the first move.
 */
export const isDrag = (pointerType: string, startX: number, x: number) =>
  pointerType !== "touch" || Math.abs(x - startX) >= 8;

/** What a stock level would have led to, given the units that really sold. */
export function plan(week: Week, stock: number) {
  if (!Number.isSafeInteger(stock) || stock < 0)
    throw Error("Stock must be a non-negative integer");
  return {
    short: Math.max(0, week.actual - stock),
    left: Math.max(0, stock - week.actual),
  };
}

/** Read a typed stock level. Returns null when it is not a usable number. */
export function parseStock(text: string, max: number) {
  const clean = text.replace(/[,\s]/g, "");
  if (!/^\d+$/.test(clean)) return null;
  const value = Number(clean);
  return value <= max ? value : null;
}

/** Groups in the order the scoreboard shows: best result for the model first. */
export function ranked(groups: Report["groups"]) {
  return (Object.keys(groups) as GroupKey[]).sort(
    (a, b) =>
      groups[a].tests.naive.change - groups[b].tests.naive.change,
  );
}

/** Round chart ceiling with four even steps. */
export function axis(rows: Week[]) {
  const top = Math.max(...rows.flatMap((w) => [w.actual, w.high]));
  const raw = top / 4;
  const size = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((m) => m * size)
    .find((s) => s >= raw)!;
  return [0, 1, 2, 3, 4].map((i) => i * step);
}
