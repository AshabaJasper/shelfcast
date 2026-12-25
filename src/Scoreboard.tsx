import {
  METHODS,
  NAMES,
  ranked,
  share,
  type GroupKey,
  type Report,
  type Rival,
} from "./metrics";

const RIVALS: [Rival, string][] = [
  ["naive", "Same as last week"],
  ["best", "Best simple rule"],
];

export function Scoreboard({
  groups,
  rival,
  setRival,
  group,
  pick,
}: {
  groups: Report["groups"];
  rival: Rival;
  setRival: (r: Rival) => void;
  group: GroupKey;
  pick: (g: GroupKey) => void;
}) {
  const keys = ranked(groups);
  const widest = Math.max(
    ...keys.flatMap((k) =>
      RIVALS.map(([r]) => Math.abs(groups[k].tests[r].change)),
    ),
  );
  return (
    <div className="board">
      <h3>Who missed by less?</h3>
      <fieldset className="switch">
        <legend>Compare the model with</legend>
        {RIVALS.map(([value, text]) => (
          <label key={value}>
            <input
              type="radio"
              name="rival"
              checked={rival === value}
              onChange={() => setRival(value)}
            />
            <span>{text}</span>
          </label>
        ))}
      </fieldset>
      <div className="sides" aria-hidden="true">
        <span>Simple rule ahead</span>
        <span>Model ahead</span>
      </div>
      <ul className="rows">
        {keys.map((key) => {
          const test = groups[key].tests[rival];
          const winner = test.modelWins ? "Model" : METHODS[test.rule as "naive"];
          return (
            <li key={key}>
              <button
                className="score"
                aria-pressed={group === key}
                onClick={() => pick(key)}
              >
                <span className="who">{NAMES[key]}</span>
                <span className="track" aria-hidden="true">
                  <i
                    className={
                      (test.modelWins ? "win" : "loss") +
                      (test.beyondChance ? " sure" : "")
                    }
                    style={{ width: `${(Math.abs(test.change) / widest) * 50}%` }}
                  />
                </span>
                <span className="verdict">
                  <b>{winner}</b>
                  <small>
                    by {share(test.change)},{" "}
                    {test.beyondChance ? "beyond chance" : "could be chance"}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="key">
        <span>
          <i className="win sure" /> Solid: beyond chance
        </span>
        <span>
          <i className="win" /> Striped: could be chance
        </span>
      </p>
      <p className="note">
        The percentage is how much smaller or larger the model's average miss was
        than the rule's.{" "}
        {rival === "best" &&
          "The best simple rule is chosen after the event, which makes it the hardest rival. "}
        Pick a group to see its weeks.
      </p>
    </div>
  );
}
