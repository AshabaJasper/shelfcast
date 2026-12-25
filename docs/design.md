# Design notes

What was decided, and why. For a teaching walkthrough, see [how-it-works.md](how-it-works.md).

## Data

- 52 complete weeks, Monday to Sunday, from 6 December 2010.
- Rows are dropped when the invoice is a cancellation, or the quantity or price is zero or less.
- A cancellation also removes its original sale: same stock code, customer and quantity, at or before the cancellation, most recent first. 2,899 of 9,288 cancellation rows match a sale. The rest do not, for example because only part of an order came back.
- Product groups match whole upper-case words, in the order BAG, MUG, CLOCK, CANDLE, BOX, HEART, JAR, LIGHT. Plurals and punctuation can be missed.
- Totals cover every country the shop sold to.

**Trade-off: when is a cancellation known?** `weekly.csv` uses every matched cancellation, so a week's total means "orders that stood". That uses news from after the week ended. `weekly_same_week.csv` uses only what was known by the end of the week. The report scores both.

## Replay

- Expanding window, refit every week, one week ahead.
- Weeks 0-15 train only. Weeks 16-27 practise. Weeks 28-51 are scored.
- One pooled gradient boosting model with absolute-error loss: 48 trees, depth 2, learning rate 0.05, at least 6 rows per leaf, seed 17.
- These settings came with the first version of the project, with no record of how they were chosen. The report tries nine combinations of trees and depth and publishes the spread. It does not select from them.

## Simple rules

- Last week, 4-week average, and simple exponential smoothing with alpha from 0.1 to 0.9.
- For the scored weeks, alpha is chosen per group on weeks 16-27.
- Within the practice weeks it is re-chosen each week from earlier weeks. Otherwise the "which would you have picked" question would judge smoothing on the weeks that tuned it.
- No seasonal rule is possible with one year of data.

## Tests of the gaps

- Diebold-Mariano on absolute errors, with the Harvey, Leybourne and Newbold correction and a t distribution with 23 degrees of freedom.
- Holm adjustment over the eight groups, separately for each rival. "Beyond chance" means adjusted p below 0.05.
- With 24 weeks the tests can only see large gaps. "Could be chance" does not mean "no difference".

## Likely range

- Radius: past absolute errors, sorted, at rank `ceil(0.8 x (n + 1))`, capped at n. The lower end stops at zero.
- Verdict: 16 to 22 hits of 24 is "about right". The limits come from a binomial distribution with under 5% in each tail. This treats weeks as independent, which is only roughly true.
- Width is reported beside the verdict, because a range can hit its target and still be too wide to use.

## Page

- The scoreboard is the main visual. Bars point right when the model is ahead and left when the rule is. Solid means beyond chance, striped means it could be chance, and both are written out in words.
- Pointing at a week previews it in the chart and the stock check. Clicking keeps it. On touch, dragging previews and lifting the finger keeps the week. Without this split, moving the mouse to the stock check would change the week on the way.
- The chart is one slider control, not 24 buttons.
- No requests to other sites. Fonts are bundled and charts are hand-written SVG.

## Reproducibility

JSON is written with rounded floats and `\n` line endings, so Windows and Linux should produce the same files. GitHub rebuilds `forecast.json`, `report.json` and the README tables and fails on any difference. The SVG figures are not compared, because drawing can differ between machines.

## Next

More seasons first, then lead times, promotions and the cost of running out against the cost of leftovers.
