import { useState } from "react";
import { day, parseStock, plan, units, type Week } from "./metrics";

/** `chosen` is null while the visitor follows the forecast. */
export function StockCheck({
  rows,
  active,
  pin,
  chosen,
  choose,
}: {
  rows: Week[];
  active: number;
  pin: (i: number) => void;
  chosen: number | null;
  choose: (n: number | null) => void;
}) {
  const [typed, type] = useState<string | null>(null);
  const w = rows[active];
  const max = Math.ceil(
    Math.max(...rows.flatMap((r) => [r.actual, r.high])) * 1.25,
  );
  const stock = chosen ?? w.pred;
  const bad = typed !== null && parseStock(typed, max) === null;
  const { short, left } = plan(w, stock);

  function set(value: number | null) {
    type(null);
    choose(value);
  }
  return (
    <section className="stock" aria-labelledby="stock-title">
      <h4 id="stock-title">What-if stock check</h4>
      <p className="note">
        Suppose you had put this many units on the shelf for one week. The result is
        your stock minus what really sold. Nothing is restocked mid-week.
      </p>
      <div className="fields">
        <div>
          <label htmlFor="week">Week starting</label>
          <select id="week" value={active} onChange={(e) => pin(+e.target.value)}>
            {rows.map((r, i) => (
              <option key={r.week} value={i}>
                {day(r.week, true)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="stock">Units you stocked</label>
          <input
            id="stock"
            inputMode="numeric"
            autoComplete="off"
            value={typed ?? units(stock)}
            aria-invalid={bad}
            aria-describedby={bad ? "stock-error" : undefined}
            onChange={(e) => {
              const value = parseStock(e.target.value, max);
              type(e.target.value);
              if (value !== null) choose(value);
            }}
            onBlur={() => !bad && type(null)}
          />
        </div>
        <button onClick={() => set(null)}>Use the forecast</button>
      </div>
      <p id="stock-error" className="error" role="alert">
        {bad && `Enter a whole number from 0 to ${units(max)}.`}
      </p>
      <input
        type="range"
        aria-label="Slide to change the units you stocked"
        aria-valuetext={`${units(stock)} units`}
        min={0}
        max={max}
        value={stock}
        onChange={(e) => set(+e.target.value)}
      />
      <dl className="outcome">
        <div>
          <dt>Really sold</dt>
          <dd>{units(w.actual)}</dd>
        </div>
        <div className={short ? "bad" : ""}>
          <dt>Ran short by</dt>
          <dd>{units(short)}</dd>
        </div>
        <div className={left ? "caution" : ""}>
          <dt>Left over</dt>
          <dd>{units(left)}</dd>
        </div>
      </dl>
    </section>
  );
}
