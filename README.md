# Shelfcast

[![Verify](https://github.com/AshabaJasper/shelfcast/actions/workflows/check.yml/badge.svg)](https://github.com/AshabaJasper/shelfcast/actions/workflows/check.yml) &nbsp; **[Open live demo](https://ashabajasper.github.io/AshabaJasper/shelfcast/)** · [Vercel](https://shelfcast-ashaba.vercel.app) · [Design notes](docs/design.md) · [MIT license](LICENSE) · [Ashaba Joshua Jasper](https://ashabajasper.dev)

**Would a better forecast have changed the order?** Shelfcast replays a year of sales from a UK retailer shipping to multiple countries and turns one-week predictions into a stock-planning exercise.

For bags, gradient boosting reduced mean absolute error by **25.9%** against repeating last week. Across all eight product families, the model won **three** comparisons. The other five are just as useful when deciding what to deploy.

**Try it** &nbsp; Select **Mugs**, then **Jars**. The baseline wins for jars. Pick any week on the chart, change the available stock and inspect the implied surplus or shortage. Export the 24 predictions as CSV.

[![Weekly actual sales, one-step forecasts, residual band and stock planning controls](docs/demo.png)](https://ashabajasper.github.io/AshabaJasper/shelfcast/)

## Backtest results

Each row covers the same 24 Mondays from 20 June to 28 November 2011. Lower mean absolute error is better. The last column counts observed totals inside the nominal 80% band.

| Family | Boosting MAE | Last week MAE | Inside band |
| --- | ---: | ---: | ---: |
| Bags | **2,989.3** | 4,035.9 | 20/24 |
| Mugs | **735.6** | 1,202.9 | 20/24 |
| Clocks | **355.4** | 455.0 | 15/24 |
| Candles | 404.5 | **399.5** | 14/24 |
| Boxes | 1,157.0 | **1,148.8** | 19/24 |
| Hearts | 2,019.1 | **1,908.6** | 17/24 |
| Jars | 273.9 | **253.0** | 24/24 |
| Lights | 898.2 | **856.8** | 15/24 |

The demo’s **Compare all groups** table uses the same saved predictions as the chart. The nominal 80% band covers only 14 of 24 weeks for candles. A buyer planning for a busy period should check that shortfall before trusting the upper bound. The band is calibrated on past absolute errors and can lag abrupt shifts.

## Reproduce the experiment

Use Python 3.13 in a virtual environment. The [weekly totals](weekly.csv) are included, so retraining needs no customer records.

```sh
python -m pip install -r requirements.txt
python pipeline/backtest.py
python -m unittest discover -s pipeline
```

To rebuild the weekly input, run `python pipeline/extract.py` before the backtest. It downloads a checksum-verified UCI workbook with 541,909 source rows and aggregates eligible sales without retaining customer IDs in the output.

## Why the baseline matters

The [backtest](pipeline/backtest.py) retrains a pooled regressor at each weekly cutoff using past observations only. The [tests](pipeline/test_backtest.py) change future observations and check that earlier forecasts stay fixed. The browser consumes [saved predictions](src/forecast.json) and calculates errors and inventory gaps locally.

Observed sales can understate demand when a product sells out. The slider assumes one week's stock and no replenishment. These historical results do not estimate profit or establish which model will win next season.

## Run locally

Use Node.js 24 and npm. The demo runs in the browser without an API key.

```sh
git clone https://github.com/AshabaJasper/shelfcast.git
cd shelfcast
npm ci
npm test
npm run build
npm run dev
```

Open the local URL printed by Vite. For changes, include a small regression test and run the checks above. [Design notes](docs/design.md) explain the data contract and tradeoffs.

## Data and license

Daqing Chen (2015), [Online Retail](https://doi.org/10.24432/C5BW33), UCI Machine Learning Repository, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This project groups and aggregates selected sales and adds forecasts.

Code is available under the [MIT license](LICENSE).
