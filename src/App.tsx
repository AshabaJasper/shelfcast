import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ArrowUpRight, Download } from "lucide-react";
import { Chart } from "./Chart";
import { Scoreboard } from "./Scoreboard";
import { StockCheck } from "./StockCheck";
import {
  METHODS,
  NAMES,
  day,
  list,
  ranked,
  share,
  units,
  type GroupKey,
  type Method,
  type Rival,
} from "./metrics";
import forecasts from "./forecast.json";
import report from "./report.json";

const REPO = "https://github.com/AshabaJasper/shelfcast";
const { groups, counts, scoredWeeks, calibrationWeeks, plausibleHits } = report;
const keys = ranked(groups);
const total = keys.length;
const learnWeeks = 16;
const names = (codes: string[]) =>
  list(codes.map((k) => NAMES[k as GroupKey].toLowerCase()));

const others = report.settings
  .filter((s) => !s.used)
  .map((s) => s.winsVsLastWeek);
const spike = forecasts.LIGHT.reduce(
  (worst, w, i, all) =>
    w.actual - w.pred > all[worst].actual - all[worst].pred ? i : worst,
  0,
);
const jars = groups.JAR.range;
const STEPS: {
  group: GroupKey;
  rival: Rival;
  week: number;
  title: string;
  notice: string;
}[] = [
  {
    group: "BAG",
    rival: "naive",
    week: 12,
    title: "See the model win",
    notice: `Bags. The dashed forecast stays calm while sales jump about. Copying last week chases every jump, so its average miss is ${units(groups.BAG.miss.naive)} units against ${units(groups.BAG.miss.pred)} for the model.`,
  },
  {
    group: "LIGHT",
    rival: "best",
    week: spike,
    title: "See a simple rule win",
    notice: `Lights. In the week of ${day(forecasts.LIGHT[spike].week, true)} sales leapt to ${units(forecasts.LIGHT[spike].actual)} and the model expected ${units(forecasts.LIGHT[spike].pred)}. It took weeks to catch up. A plain 4-week average missed by less overall.`,
  },
  {
    group: "JAR",
    rival: "naive",
    week: 6,
    title: "See a range too wide to help",
    notice: `Jars. The shaded range held the real figure in all ${jars.weeks} weeks. That sounds perfect, but it was meant to hold about ${Math.round(jars.weeks * 0.8)}. On average it spans ${Math.round(jars.relativeWidth * 100)}% of the forecast, too loose to order from.`,
  },
];

function rangeText(key: GroupKey) {
  const { range, miss, earlyMiss } = groups[key];
  const width = `On average the range spans ${Math.round(range.relativeWidth * 100)}% of the forecast`;
  const cause = `It is built from earlier misses, which averaged ${units(earlyMiss.pred)} units in the practice weeks. In the scored weeks the average was ${units(miss.pred)}.`;
  if (range.verdict === "about right")
    return range.relativeWidth > 1
      ? `${width}. It hits its target, but a range wider than the forecast itself is little help when ordering.`
      : `${width}.`;
  return `${width}. ${cause}`;
}

function Tally() {
  const side = (wins: boolean) =>
    keys.filter((k) => groups[k].tests.naive.modelWins === wins);
  return (
    <figure className="tally">
      <figcaption>Whose forecasts missed by less in 2011?</figcaption>
      <div>
        {[true, false].map((wins) => (
          <div key={String(wins)} className={wins ? "win" : "loss"}>
            <p>
              <b>{side(wins).length}</b> {wins ? "Model" : "Same as last week"}
            </p>
            <ul>
              {side(wins).map((k) => (
                <li
                  key={k}
                  className={groups[k].tests.naive.beyondChance ? "sure" : ""}
                >
                  {NAMES[k]}
                  {groups[k].tests.naive.beyondChance && (
                    <small>beyond chance</small>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </figure>
  );
}

function HowItWorks() {
  const steps = [
    ["Clean", "Remove cancelled orders, then add up units sold per week."],
    ["Learn", "Fit the model on past weeks only."],
    ["Forecast", "Predict the next week, with a likely range."],
    ["Check", "Reveal what really sold and record the miss."],
    ["Score", "Compare the misses with three simple rules."],
  ];
  const phases = [
    [learnWeeks, "first weeks: learning only"],
    [calibrationWeeks, "practice weeks: set the ranges"],
    [scoredWeeks, "scored weeks: every result on this page"],
  ] as const;
  return (
    <section aria-labelledby="how">
      <h2 id="how">How it works</h2>
      <ol className="flow">
        {steps.map(([title, text]) => (
          <li key={title}>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <div className="phases">
        {phases.map(([n, text], p) => (
          <div key={text} className={`phase p${p}`} style={{ flexGrow: n }}>
            <div aria-hidden="true">
              {Array.from({ length: n }, (_, i) => (
                <i key={i} />
              ))}
            </div>
            <p>
              <b>{n}</b> {text}
            </p>
          </div>
        ))}
      </div>
      <div className="prose">
        <p>
          The program walks through the year one week at a time. Before each week it
          refits the model using earlier weeks only, then commits to a forecast. A
          test in the code changes the future figures and checks that no forecast
          moves.
        </p>
        <p>
          The model is many small decision trees added together, each correcting the
          ones before. Each forecast is worked out from the last six weeks of sales.
          The simple rules see past weeks only, too.{" "}
          <a href={`${REPO}/blob/main/docs/how-it-works.md`}>
            Read the full walkthrough
          </a>
        </p>
      </div>
    </section>
  );
}

const TERMS: [string, string][] = [
  [
    "Average miss",
    "How far a forecast was from real sales, ignoring direction, averaged over the scored weeks. Its technical name is mean absolute error.",
  ],
  [
    "Simple rule",
    "A forecast needing no learning, also called a baseline. A model that cannot beat one is not worth running.",
  ],
  [
    "4-week average",
    "Forecast next week as the mean of the last four weeks. Also called a moving average.",
  ],
  [
    "Smoothed average",
    "A running average that leans towards recent weeks. Its technical name is simple exponential smoothing.",
  ],
  [
    "Likely range (80%)",
    "A band meant to hold the real figure in 8 weeks out of 10. Also called a prediction interval.",
  ],
  [
    "Beyond chance",
    "A gap this size would be rare if both methods were equally good. Judged by a Diebold-Mariano test at the 5% level, adjusted for testing eight groups.",
  ],
  [
    "The model",
    "Gradient boosting: many small decision trees, each fitted to correct the errors of the ones before.",
  ],
  [
    "Replay",
    "Forecasting past weeks as if they had not happened yet. Also called a walk-forward backtest.",
  ],
];

export function App() {
  const [group, setGroup] = useState<GroupKey>("BAG");
  const [rival, setRival] = useState<Rival>("naive");
  const [pinned, pin] = useState(STEPS[0].week);
  const [hovered, preview] = useState<number | null>(null);
  const [stock, setStock] = useState<number | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [visit, setVisit] = useState(0);
  const detail = useRef<HTMLHeadingElement>(null);

  const rows = forecasts[group];
  const active = hovered ?? pinned;
  const w = rows[active];
  const g = groups[group];
  const test = g.tests[rival];
  const fragile =
    rival === "naive" &&
    !report.sameWeekCancellations.vsLastWeek[group].beyondChance;
  const best = Math.min(...Object.values(g.miss));

  // A preview left by a resting mouse would hide a week chosen elsewhere.
  function keep(i: number) {
    preview(null);
    pin(i);
  }
  function show(next: GroupKey) {
    flushSync(() => {
      setGroup(next);
      setStock(null);
      setStep(null);
      setVisit(visit + 1);
    });
    // With one column the chart sits below the list, so bring it into view.
    if (!window.matchMedia("(min-width: 1080px)").matches) reveal();
  }
  function reveal() {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    detail.current?.focus({ preventScroll: true });
    detail.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  }
  function run(i: number) {
    const s = STEPS[i];
    // Render first: a new rival changes the height of the list above the chart.
    flushSync(() => {
      setGroup(s.group);
      setRival(s.rival);
      keep(s.week);
      setStock(null);
      setStep(i);
      setVisit(visit + 1);
    });
    reveal();
  }
  const csv = [
    "week,sold,model,last_week,four_week_average,smoothed_average,range_low,range_high",
    ...rows.map((r) =>
      [r.week, r.actual, r.pred, r.naive, r.average, r.smooth, r.low, r.high].join(),
    ),
  ].join("\n");

  return (
    <>
      <a className="skip" href="#question">
        Skip to content
      </a>
      <header>
        <div className="wrap">
          <a className="brand" href="#question">
            Shelfcast
          </a>
          <nav aria-label="Links">
            <a href="https://ashabajasper.github.io/AshabaJasper/">
              Ashaba Jasper<span className="wide"> - ML and data portfolio</span>
            </a>
            <a href={REPO}>
              Code <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <section className="hero" id="question">
          <div>
            <h1>Would a smarter forecast have beaten "same as last week"?</h1>
            <p className="answer">
              In <b>{counts.winsVsLastWeek} of {total}</b> product groups, yes.{" "}
              {counts.solidWinsVsLastWeek.length
                ? `Only for ${names(counts.solidWinsVsLastWeek)} is the gap too large to put down to luck.`
                : "None of those gaps is clear of luck."}{" "}
              Against the best of three simple rules, the model wins{" "}
              <b>{counts.winsVsBestRule} of {total}</b>, and{" "}
              {counts.solidWinsVsBestRule.length
                ? `only ${names(counts.solidWinsVsBestRule)} is clear of luck`
                : "no win there is clear of luck"}
              .
            </p>
          </div>
          <Tally />
        </section>

        <section aria-labelledby="what">
          <h2 id="what">What you are looking at</h2>
          <dl className="facts">
            <div>
              <dt>Real sales from 2011</dt>
              <dd>
                The order records come from a UK online gift shop. This page replays{" "}
                {scoredWeeks} of those weeks, {day(report.firstWeek, true)} to{" "}
                {day(report.lastWeek, true)} 2011. It is not a live forecast.
              </dd>
            </div>
            <div>
              <dt>A model that sees only the past</dt>
              <dd>
                Each week it learns from earlier sales and predicts units sold in the
                next week, for {total} groups such as bags, mugs and jars.
              </dd>
            </div>
            <div>
              <dt>Measured by the average miss</dt>
              <dd>
                How many units each forecast was out by, compared with rules a
                shopkeeper could do on paper. Smaller is better.
              </dd>
            </div>
          </dl>
        </section>

        <section aria-labelledby="try">
          <h2 id="try">Try it</h2>
          <ol className="steps">
            {STEPS.map((s, i) => (
              <li key={s.group}>
                <button aria-pressed={step === i} onClick={() => run(i)}>
                  <b>{i + 1}</b>
                  <span>
                    {s.title}
                    <small>
                      {NAMES[s.group]}, week of {day(forecasts[s.group][s.week].week, true)}
                    </small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="tool">
          <h2 id="tool">The scoreboard</h2>
          <div className="tool">
            <Scoreboard
              groups={groups}
              rival={rival}
              setRival={setRival}
              group={group}
              pick={show}
            />
            <div className="detail">
              <h3 ref={detail} tabIndex={-1}>
                {NAMES[group]}, week by week
              </h3>
              <p className="notice" role="status">
                {step !== null && (
                  <span>
                    <b>What to notice.</b> {STEPS[step].notice}
                  </span>
                )}
              </p>
              <dl className="readout">
                <div>
                  <dt>Week starting</dt>
                  <dd>{day(w.week)}</dd>
                </div>
                <div>
                  <dt>Units sold</dt>
                  <dd>{units(w.actual)}</dd>
                </div>
                <div>
                  <dt>Model's forecast</dt>
                  <dd>{units(w.pred)}</dd>
                </div>
                <div>
                  <dt>Likely range (80%)</dt>
                  <dd>
                    {units(w.low)} to {units(w.high)}
                  </dd>
                </div>
              </dl>
              <Chart
                name={NAMES[group]}
                rows={rows}
                active={active}
                preview={preview}
                pin={pin}
              />
              <p className="note">
                Point at a week to preview it, or click to keep it. With a keyboard,
                focus the chart and use the arrow keys.
              </p>

              <div className="results">
                <section aria-labelledby="misses">
                  <h4 id="misses">Average miss (units per week)</h4>
                  <dl className="methods">
                    {(Object.keys(METHODS) as Method[]).map((m) => (
                      <div key={m} className={m === "pred" ? "model" : ""}>
                        <dt>
                          {m === "pred"
                            ? "Model's average miss"
                            : m === "naive"
                              ? "'Same as last week' average miss"
                              : `${METHODS[m]} rule`}
                        </dt>
                        <dd>
                          {units(g.miss[m])}
                          {g.miss[m] === best && <small>lowest</small>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p>
                    The model's average miss was {share(test.change)}{" "}
                    {test.modelWins ? "smaller" : "larger"} than{" "}
                    {test.rule === "naive"
                      ? "'same as last week'"
                      : `the ${METHODS[test.rule as Method].toLowerCase()}`}
                    .{" "}
                    {test.beyondChance
                      ? `Over ${scoredWeeks} weeks, that is more than chance would explain.${fragile ? " Under a stricter rule for cancelled orders it could be chance: see Limits." : ""}`
                      : `With only ${scoredWeeks} weeks, this gap could be chance.`}
                  </p>
                  <p>
                    Judging only by the {calibrationWeeks} practice weeks, you would
                    have picked: <b>{METHODS[g.pick.method as Method]}</b>.{" "}
                    {g.pick.wasBest
                      ? "It did turn out best."
                      : "It did not turn out best."}
                  </p>
                </section>
                <section aria-labelledby="range">
                  <h4 id="range">Can you trust the likely range?</h4>
                  <p className={`flag ${g.range.verdict.replace(" ", "-")}`}>
                    {g.range.verdict[0].toUpperCase() + g.range.verdict.slice(1)}
                  </p>
                  <p>
                    It held the real figure in {g.range.inside} of {g.range.weeks}{" "}
                    weeks. A sound 80% range would score {plausibleHits[0]} to{" "}
                    {plausibleHits[1]}.
                  </p>
                  <p>{rangeText(group)}</p>
                </section>
              </div>

              <StockCheck
                key={visit}
                rows={rows}
                active={active}
                pin={keep}
                chosen={stock}
                choose={setStock}
              />
              <a
                className="button"
                download={`${NAMES[group].toLowerCase()}-weekly-forecasts.csv`}
                href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
              >
                <Download size={16} aria-hidden="true" /> Download these{" "}
                {scoredWeeks} weeks (CSV)
              </a>
            </div>
          </div>
        </section>

        <section aria-labelledby="terms">
          <h2 id="terms">Terms</h2>
          <dl className="terms">
            {TERMS.map(([term, text]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{text}</dd>
              </div>
            ))}
          </dl>
        </section>

        <HowItWorks />

        <section aria-labelledby="limits">
          <h2 id="limits">Limits</h2>
          <ul className="limits">
            <li>
              {scoredWeeks} weeks is a small sample. Most gaps on the scoreboard could
              be luck.
            </li>
            <li>
              There is one year of data, so no method can learn yearly seasons such as
              the run-up to Christmas.
            </li>
            <li>
              Some orders were cancelled weeks later. Removing them uses knowledge a
              shop would not have had yet. Counting only same-week cancellations, the
              bags gap is {share(report.sameWeekCancellations.vsLastWeek.BAG.change)}{" "}
              and{" "}
              {report.sameWeekCancellations.vsLastWeek.BAG.beyondChance
                ? "still beyond chance"
                : "could be chance"}
              .
            </li>
            <li>
              Sales are not the same as demand. If an item sold out, the records do not
              show who left empty-handed.
            </li>
            <li>
              Groups come from one keyword in the product name, so "heart bag" counts as
              a bag and some products are missed.
            </li>
            <li>
              The model's settings were fixed by hand and the reason was not recorded.
              With {others.length} other settings the model won {Math.min(...others)}{" "}
              to {Math.max(...others)} of {total} groups against last week.
            </li>
          </ul>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <p>
            Data: Daqing Chen (2015),{" "}
            <a href="https://doi.org/10.24432/C5BW33">Online Retail</a>, UCI Machine
            Learning Repository,{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>,
            grouped and added up by week.
          </p>
          <p>
            Code: <a href={REPO}>AshabaJasper/shelfcast</a>,{" "}
            <a href={`${REPO}/blob/main/LICENSE`}>MIT licence</a>.
          </p>
        </div>
      </footer>
    </>
  );
}
