import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { axis, day, isDrag, units, type Week } from "./metrics";

const HEIGHT = 300,
  TOP = 12,
  BASE = 262,
  LEFT = 52,
  RIGHT = 12;

export function Chart({
  name,
  rows,
  active,
  preview,
  pin,
}: {
  name: string;
  rows: Week[];
  active: number;
  preview: (i: number | null) => void;
  pin: (i: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const startX = useRef(0);
  const [width, setWidth] = useState(680);
  // Draw at the real pixel width, so labels keep their size on a phone. Measured before
  // the first paint, so the chart is never shown at a guessed width.
  useLayoutEffect(() => {
    const fit = (pixels: number) => setWidth(Math.max(240, Math.round(pixels)));
    fit(box.current!.clientWidth);
    const watcher = new ResizeObserver(([entry]) => fit(entry.contentRect.width));
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  const last = rows.length - 1;
  const ticks = axis(rows);
  const stride = (width - LEFT - RIGHT) / last;
  const x = (i: number) => LEFT + i * stride;
  const y = (n: number) => BASE - ((BASE - TOP) * n) / ticks[4];
  const points = (k: "actual" | "pred" | "high" | "low") =>
    rows.map((w, i) => `${x(i).toFixed(1)},${y(w[k]).toFixed(1)}`);
  const every = Math.ceil(64 / stride);
  const w = rows[active];

  function at(e: PointerEvent) {
    const left = box.current!.getBoundingClientRect().left;
    const i = Math.round((e.clientX - left - LEFT) / stride);
    return Math.min(last, Math.max(0, i));
  }
  function key(e: KeyboardEvent) {
    const next = {
      ArrowRight: active + 1,
      ArrowUp: active + 1,
      ArrowLeft: active - 1,
      ArrowDown: active - 1,
      PageUp: active + 4,
      PageDown: active - 4,
      Home: 0,
      End: last,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    preview(null);
    pin(Math.min(last, Math.max(0, next)));
  }

  return (
    <>
      <div
        ref={box}
        className="chart"
        role="slider"
        tabIndex={0}
        aria-label={`${name}: choose a week on the chart`}
        aria-valuemin={1}
        aria-valuemax={rows.length}
        aria-valuenow={active + 1}
        aria-valuetext={`Week of ${day(w.week, true)}: ${units(w.actual)} sold, forecast ${units(w.pred)}, likely range ${units(w.low)} to ${units(w.high)}`}
        onKeyDown={key}
        onPointerDown={(e) => {
          dragged.current = false;
          startX.current = e.clientX;
        }}
        onPointerMove={(e) => {
          // The wobble of a resting finger is not a drag: it must not preview or keep a week.
          if (!dragged.current && !isDrag(e.pointerType, startX.current, e.clientX)) return;
          dragged.current = true;
          preview(at(e));
        }}
        // A finger has no hover, so a drag keeps the week it lifts from. A still
        // touch is left to onClick, which ignores a touch that only stops a scroll.
        onPointerUp={(e) => {
          if (dragged.current && e.pointerType !== "mouse") pin(at(e));
        }}
        onPointerLeave={() => preview(null)}
        onPointerCancel={() => preview(null)}
        onClick={(e) => pin(at(e as unknown as PointerEvent))}
      >
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line className="grid" x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} />
              <text x={LEFT - 8} y={y(t) + 4} textAnchor="end">
                {units(t)}
              </text>
            </g>
          ))}
          <polygon
            className="range"
            points={[...points("high"), ...points("low").reverse()].join(" ")}
          />
          <line className="cursor" x1={x(active)} x2={x(active)} y1={TOP} y2={BASE} />
          <polyline className="forecast" points={points("pred").join(" ")} />
          <polyline className="actual" points={points("actual").join(" ")} />
          <circle className="dot-forecast" cx={x(active)} cy={y(w.pred)} r={5} />
          <circle className="dot-actual" cx={x(active)} cy={y(w.actual)} r={5} />
          {rows.map(
            (r, i) =>
              i % every === 0 &&
              x(i) < width - 20 && (
                <text key={r.week} x={x(i)} y={BASE + 24} textAnchor="middle">
                  {day(r.week)}
                </text>
              ),
          )}
        </svg>
      </div>
      <p className="key" aria-hidden="true">
        <span>
          <i className="line" /> Units sold
        </span>
        <span>
          <i className="line dashed" /> Model's forecast
        </span>
        <span>
          <i className="swatch" /> Likely range (80%)
        </span>
      </p>
      <div className="hidden">
        <table>
          <caption>{name}: units per week in 2011</caption>
          <thead>
            <tr>
              <th scope="col">Week starting</th>
              <th scope="col">Units sold</th>
              <th scope="col">Model's forecast</th>
              <th scope="col">Same as last week</th>
              <th scope="col">Likely range (80%)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.week}>
                <th scope="row">{day(r.week, true)}</th>
                <td>{units(r.actual)}</td>
                <td>{units(r.pred)}</td>
                <td>{units(r.naive)}</td>
                <td>
                  {units(r.low)} to {units(r.high)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
