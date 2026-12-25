# How Shelfcast works

A walkthrough for someone new to forecasting. Read it with the code open. Each step names the file and the lines.

By the end you should be able to answer three questions:

1. How do you test a forecast fairly?
2. How do you tell a real improvement from luck?
3. How do you check a "likely range"?

## 1. From order lines to weekly totals

File: [pipeline/extract.py](../pipeline/extract.py)

The raw workbook has 541,909 rows. Each row is one product on one invoice. We want something much smaller: units sold per week for eight product groups.

**Picking the group (lines 27-29).** We split the product name into words and look for a fixed list, in order: BAG, MUG, CLOCK, CANDLE, BOX, HEART, JAR, LIGHT. "RED HEART BAG" is a bag, because BAG comes first in the list. This is crude, but anyone can check it.

**Removing cancelled orders (lines 40-67).** On 18 January 2011 the data shows:

| Time | Invoice | Units |
| --- | --- | ---: |
| 10:01 | 541431 | 74,215 jars |
| 10:17 | C541433 | -74,215 jars |

Dropping only the "C" row leaves 74,215 jars that nobody bought. A normal week sells about 900. So each cancellation is matched to a sale with the same stock code, the same customer and the same quantity, made earlier. Both are removed.

Two details to notice:

- One cancellation removes one sale only, the most recent. A regular customer who orders 10 jars every week does not lose every order.
- Rows with no customer number are never matched. We would be guessing.

**A trap.** Suppose a sale in June is cancelled in July. If we remove it from June, a forecast made in late June is using news from July. That is a small leak of the future. So the script writes a second file, `weekly_same_week.csv`, which only uses cancellations made in the same week as the sale. Step 8 compares the two.

## 2. Turning history into clues for the model

File: [pipeline/backtest.py](../pipeline/backtest.py), lines 20-28

A model needs numbers to learn from, called features. For each week we use seven:

- the last four weeks of sales,
- their average,
- their spread, highest minus lowest,
- the change from the first of the four to the last.

Bags sell about 12,000 a week and clocks about 550. To let one model learn from both, every number is divided by the group's own typical week: the median of its last six weeks. The model then predicts a ratio, such as 1.1 times a typical week. We multiply back at the end.

**Worked example.** Before the week of 20 June, the last six weeks of bag sales were:

```text
20,789   12,760   13,023   8,692   11,507   12,475
```

The median is 12,617.5. The last week becomes 12,475 / 12,617.5 = 0.99. The model's forecast, scaled back up, is 13,183. The shop really sold 12,429. The miss is 754 units.

## 3. The model

File: [pipeline/backtest.py](../pipeline/backtest.py), lines 31-51

The model is **gradient boosting**. Picture a very small decision tree: "if last week was above 1.2, guess lower". On its own it is a poor forecaster. So we look at its errors, fit a second small tree to them, add a fraction of it, and repeat until there are 48 trees.

One model learns from all eight groups together. This is called pooling. Each group alone has too few weeks.

## 4. Replaying the year

File: [pipeline/backtest.py](../pipeline/backtest.py), lines 59-99

This is the heart of the project. You may never score a model on weeks it has already seen. With time series you also may not shuffle the weeks, because then the model would learn from the future.

So we walk forward. For each week:

1. refit the model using only earlier weeks,
2. write down a forecast,
3. look at the real figure and record the miss,
4. move on one week.

The 52 weeks have three roles. The code counts from 0:

| Weeks | Count | Role |
| --- | ---: | --- |
| 0-15 | 16 | Learning only |
| 16-27 | 12 | Practice: forecasts are made, and their misses set the first ranges |
| 28-51 | 24 | Scored: every published result |

**How do we know nothing leaks?** The tests in [pipeline/test_backtest.py](../pipeline/test_backtest.py) replace future weeks with 99,999 and check that no forecast moves. Try breaking it: change `range(FIRST_TARGET, origin)` to `range(FIRST_TARGET, origin + 1)` and run the tests.

## 5. The simple rules

File: [pipeline/evaluate.py](../pipeline/evaluate.py), lines 11-38

A score means nothing on its own. Is a miss of 2,761 bags good? You need something to compare with, called a baseline.

- **Same as last week.** No work at all.
- **4-week average.** The mean of the last four weeks.
- **Smoothed average.** Keep a running level and nudge it towards each new week: `level = alpha * new + (1 - alpha) * level`. A large alpha follows the newest week. A small alpha has a long memory. We try nine values and keep the one with the smallest average miss in the practice weeks. The scored weeks play no part.

What is missing is "same week last year", a common rule in retail. It needs at least two years of data. We have one.

**Which one would you have picked?** Imagine standing at the start of the scored weeks. You could only choose by practice results. To keep that contest fair, the smoothed average re-chooses its alpha during practice from earlier weeks only. Otherwise it would be judged on the weeks that tuned it. The README shows how those picks turned out.

## 6. Is the gap real, or luck?

File: [pipeline/evaluate.py](../pipeline/evaluate.py), lines 41-67

Suppose the model's average miss is smaller. Over 24 weeks, that could be a few lucky weeks.

**The Diebold-Mariano test** takes the gap between the two misses in each week. It then asks whether the average gap is large compared with how much the gaps jump about. It returns p: the chance of a gap at least this large if the two methods were equally good.

Harvey, Leybourne and Newbold added a correction for short series. Because we forecast only one week ahead, the corrected test gives the same answer as a paired t-test. A unit test checks exactly that.

**Testing eight groups at once.** Roll a die eight times and a six is no surprise. In the same way, eight tests give luck eight chances. The Holm method raises the p values to allow for this.

**The hardest rival.** The page also compares the model with the best simple rule for each group. We pick that rule after seeing the results, which flatters the rule. That is on purpose: a model that wins anyway has earned it.

## 7. Checking the likely range

Files: [pipeline/backtest.py](../pipeline/backtest.py), lines 54-56, and [pipeline/evaluate.py](../pipeline/evaluate.py), lines 70-86

The range is built from past misses. Sort the misses so far, go about 80% of the way up the list, and use that miss as the distance above and below the forecast. For bags, the 12 practice misses are:

```text
103  226  490  912  1,136  2,164  2,206  3,851  4,955  5,041  6,861  13,305
```

The rank is 0.8 x (12 + 1) = 10.4, rounded up to 11. The 11th miss is 6,861. So the first range is 13,183 plus or minus 6,861: from 6,322 to 20,044.

The range should hold the real figure in about 80% of weeks. Two ways to fail:

- **Too narrow.** Clocks were inside in 14 of 24 weeks. A buyer trusting that range is caught out too often.
- **Too wide.** Jars were inside in all 24. A range from zero to a million would score 24 too. It is safe and useless.

How far from 80% is too far? If the range were sound, the count of hits would follow a binomial distribution, like tosses of a coin that lands heads 80% of the time. Counts from 16 to 22 are plausible. Anything outside has under a 5% chance on that side.

Both failures have the same root. The range assumes that new misses will look like the earlier ones. For jars, the average miss shrank from 538 units in practice to 275 when scored. For clocks it grew from 227 to 354.

## 8. Writing the results

File: [pipeline/report.py](../pipeline/report.py)

- `summarise` (line 42) scores each group.
- `sensitivity` (line 116) repeats the replay with other model settings, to see whether the story depends on them. It never picks a winner.
- `build` (line 147) also repeats it with the stricter cancellation file from step 1. With that file, the bags gap is no longer beyond chance.
- `markdown` (line 185) writes the README tables, so nobody types those numbers by hand.

The checks on GitHub run all of this again and fail if the results change.

## 9. The page

Files: [src/App.tsx](../src/App.tsx), [src/Scoreboard.tsx](../src/Scoreboard.tsx), [src/Chart.tsx](../src/Chart.tsx), [src/StockCheck.tsx](../src/StockCheck.tsx)

The page does no forecasting. It reads two JSON files and draws them. The chart is one keyboard control, a slider over 24 weeks, with a hidden table for screen readers.

## Try this in class

1. Set `SETTINGS` in `backtest.py` to 500 trees and rerun. Does more learning help?
2. Change the target in `radius` from 0.8 to 0.5. Which group is affected most?
3. In `weekly.csv`, change the 520 jars in the week of 2011-01-17 to 74,735, the total before the fix. Which scores move? Why might groups other than jars change?
4. Write a fourth simple rule. Can you beat the best one without looking at the scored weeks?
