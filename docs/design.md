# Forecast design

```mermaid
flowchart LR
  A[UCI workbook] --> B[Filter and classify rows]
  B --> C[52 weekly totals per family]
  C --> D[Expanding fits]
  D --> E[Past residuals]
  E --> F[Prediction intervals]
  D --> G[Forecast JSON]
  F --> G
  G --> H[Browser planning tool]
```

## Population and time

Use 52 complete Monday–Sunday weeks starting on 6 December 2010. Reject cancellations, non-positive quantities and non-positive prices. Match space-separated uppercase tokens in this order, assigning each sale once.

```text
BAG  MUG  CLOCK  CANDLE  BOX  HEART  JAR  LIGHT
```

A HEART BAG counts as a bag. Plurals and punctuation can be missed. Unmatched rows do not contribute. This transparent rule creates exploratory families, with no claim that they form an exhaustive catalogue. Totals represent gross units sold across countries on the site.

## Walk forward

For an origin t, fit one absolute-error gradient boosting model across all eight groups. Each training target is strictly earlier than t. Divide the last four sales counts and the target by the median of the preceding six weeks, floored at one. Add the four-week mean, range and endpoint change in scaled units. Invert that scaling for the next forecast and round to a non-negative unit count.

Start fitting at week index 16. Weeks 16–27 generate 12 initial absolute errors per group. At each subsequent origin, take the sorted historical residual magnitudes for that family and use rank `ceil(0.8 × (n + 1))`, capped at n. Subtract and add this radius, clipping the lower bound at zero. Record the actual only after constructing the interval. Time dependence and seasonal shifts mean empirical coverage can depart substantially from 80%.

## Interpretation

The baseline repeats the previous observation. Percentage change is model MAE divided by baseline MAE minus one. A negative value favours the model. MAE is measured in units, so comparing raw MAE across high- and low-volume groups is misleading.

A practical extension would reserve another season for model selection, add lead times and promotion calendars, and measure lost sales and carrying costs separately. The history here spans only one year.
