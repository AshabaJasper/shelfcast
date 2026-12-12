import { useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { ChartNoAxesColumnIncreasing, Download } from "lucide-react";
import { Frame, Stats, fmt, pct } from "./ui";
import data from "./forecast.json";
import { score, plan, type Week } from "./metrics";
import "./retail.css";

const phone = window.matchMedia("(max-width: 760px)");
function subscribe(fn: () => void) {
  phone.addEventListener("change", fn);
  return () => phone.removeEventListener("change", fn);
}
const label = (day: string) =>
  new Date(day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
const names = {
  BAG: "Bags",
  MUG: "Mugs",
  BOX: "Boxes",
  CLOCK: "Clocks",
  CANDLE: "Candles",
  HEART: "Hearts",
  JAR: "Jars",
  LIGHT: "Lights",
};
type Group = keyof typeof data;

function Chart({
  rows,
  index,
  pick,
}: {
  rows: Week[];
  index: number;
  pick: (i: number) => void;
}) {
  const [preview, hover] = useState<number | null>(null);
  const step =
    Math.ceil(Math.max(...rows.flatMap((w) => [w.actual, w.high])) / 4 / 100) *
    100;
  const compact = useSyncExternalStore(subscribe, () => phone.matches),
    width = compact ? 525 : 1000,
    stride = (width - 85) / (rows.length - 1);
  const x = (i: number) => 60 + i * stride,
    y = (n: number) => 244 - (220 * n) / (4 * step);
  const line = (k: "actual" | "pred" | "high" | "low") =>
    rows.map((w, i) => x(i) + "," + y(w[k]));
  const active = preview ?? index,
    w = rows[active];
  return (
    <section className="plot">
      <div className="row between wrap">
        <h2>
          Units sold <small>· 2011</small>
        </h2>
        <p aria-live="polite">
          <b>{label(w.week)}</b> &nbsp; {fmt(w.actual)} actual &nbsp; / &nbsp;{" "}
          {fmt(w.pred)} forecast
        </p>
      </div>
      <div className="scroll">
        <svg
          viewBox={"0 0 " + width + " 286"}
          role="group"
          aria-label="Weekly units sold and one-week-ahead predictions"
          onPointerLeave={() => hover(null)}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <text x={51} y={y(step * i) + 5} textAnchor="end">
                {fmt(i * step)}
              </text>
              <line
                x1={60}
                x2={width - 15}
                y1={y(step * i)}
                y2={y(step * i)}
                stroke="#dadfd9"
              />
            </g>
          ))}
          <polygon
            fill="#e3efdf"
            points={[...line("high"), ...line("low").reverse()].join(" ")}
          />
          <polyline
            fill="none"
            stroke="#146038"
            strokeWidth={3}
            points={line("actual").join(" ")}
          />
          <polyline
            fill="none"
            stroke="#e86f12"
            strokeWidth={3}
            strokeDasharray="10 6"
            points={line("pred").join(" ")}
          />
          <line
            x1={x(active)}
            x2={x(active)}
            y1={14}
            y2={244}
            stroke="#516852"
            strokeDasharray="3 4"
          />
          <circle
            cx={x(active)}
            cy={y(w.actual)}
            r={6}
            fill="#145332"
            stroke="white"
            strokeWidth={2}
          />
          <circle
            cx={x(active)}
            cy={y(w.pred)}
            r={6}
            fill="#df6611"
            stroke="white"
            strokeWidth={2}
          />
          {rows.map((r, i) => (
            <g key={r.week}>
              {i % (compact ? 5 : 3) === 0 && (
                <text x={x(i)} textAnchor="middle" y={270}>
                  {label(r.week)}
                </text>
              )}
              <rect
                x={x(i) - stride / 2}
                width={stride}
                height={260}
                fill="transparent"
                role="button"
                tabIndex={0}
                aria-label={"Plan " + label(r.week)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    pick(i);
                  }
                }}
                onPointerEnter={() => hover(i)}
                onClick={() => pick(i)}
              />
            </g>
          ))}
        </svg>
      </div>
      <div className="legend">
        <span>Actual</span>
        <span>Forecast</span>
        <span>80% target band</span>
      </div>
    </section>
  );
}

function App() {
  const [group, choose] = useState<Group>("BAG"),
    [index, select] = useState(19);
  const rows = data[group],
    w = rows[index];
  const [qty, set] = useState(w.pred);
  function pick(i: number) {
    select(i);
    set(rows[i].pred);
  }
  const { model, baseline, change, inside } = score(rows),
    { left, short } = plan(w, qty);
  const comparisons = (Object.keys(names) as Group[]).map((key) => ({
    key,
    ...score(data[key]),
  }));
  function changeGroup(next: Group) {
    choose(next);
    set(data[next][index].pred);
  }
  const csv = [
    "week,actual,forecast,baseline,low,high",
    ...rows.map((r) =>
      [r.week, r.actual, r.pred, r.naive, r.low, r.high].join(","),
    ),
  ].join("\n");
  return (
    <Frame
      icon={<ChartNoAxesColumnIncreasing size={29} strokeWidth={4} />}
      source={
        <a href="https://doi.org/10.24432/C5BW33">
          UCI Online Retail · D. Chen · UK retailer, all destinations · CC BY
          4.0
        </a>
      }
    >
      <div className="title">
        <h1>Weekly demand</h1>
        <label className="row">
          Product group
          <select
            value={group}
            onChange={(e) => {
              const g = e.target.value as Group;
              changeGroup(g);
            }}
          >
            {(Object.keys(names) as Group[]).map((g) => (
              <option key={g} value={g}>
                {names[g]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Chart key={group} rows={rows} index={index} pick={pick} />
      <Stats
        values={[
          ["Mean absolute error", fmt(model)],
          ["Last week baseline", fmt(baseline)],
          [
            "Error change",
            change === null ? "—" : (change > 0 ? "+" : "") + pct(change),
          ],
        ]}
      />
      <section className="stock">
        <div className="plan">
          <label>
            Selected week
            <select
              aria-label="Select week"
              value={index}
              onChange={(e) => pick(+e.target.value)}
            >
              {rows.map((r, i) => (
                <option key={i} value={i}>
                  {label(r.week)}
                </option>
              ))}
            </select>
          </label>
          <label htmlFor="plan">
            Planning quantity<b>{fmt(qty)}</b>
          </label>
          <input
            id="plan"
            type="range"
            min={0}
            max={Math.ceil(Math.max(w.high, w.actual) * 1.5)}
            value={qty}
            onChange={(e) => set(+e.target.value)}
          />
          <button onClick={() => set(w.pred)}>Use forecast</button>
        </div>
        <div className="row wrap between result">
          <p aria-live="polite">
            <strong>
              {short
                ? fmt(short) + " units short"
                : left
                  ? fmt(left) + " units left"
                  : "Exact match"}
            </strong>{" "}
            against {fmt(w.actual)} observed sales.
          </p>
          <span>
            Forecast band &nbsp; {fmt(w.low)} – {fmt(w.high)}
          </span>
        </div>
      </section>
      <div className="row between wrap info">
        <p className="note">
          24 rolling forecasts · {inside} actuals inside the band.{" "}
          {model < baseline
            ? "Boosting had lower error."
            : model > baseline
              ? "Repeating last week had lower error."
              : "Both methods tied."}
        </p>
        <a
          className="link"
          download={group + "-forecast.csv"}
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
        >
          <Download size={16} />
          Export CSV
        </a>
      </div>
      <details className="compare">
        <summary>
          Compare all groups · boosting wins{" "}
          {comparisons.filter((c) => c.model < c.baseline).length} of{" "}
          {comparisons.length}
        </summary>
        <p className="note">
          Select a group to update the chart. Errors are mean absolute errors in
          units. Lower is better.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {["Group", "Boosting", "Last week", "Inside band"].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparisons.map((c) => (
                <tr key={c.key}>
                  <td>
                    <button
                      aria-pressed={group === c.key}
                      onClick={() => changeGroup(c.key)}
                    >
                      {names[c.key]}
                    </button>
                  </td>
                  <td>{c.model.toFixed(1)}</td>
                  <td>{c.baseline.toFixed(1)}</td>
                  <td>
                    {c.inside} / {data[c.key].length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </Frame>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
