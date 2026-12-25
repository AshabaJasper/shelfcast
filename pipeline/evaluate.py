"""Simple forecasting rules and the statistics used to judge the forecasts."""

from math import sqrt
from statistics import mean

from scipy.stats import binom, t as student_t

ALPHAS = [i / 10 for i in range(1, 10)]


def moving_average(history, window=4):
    """Forecast next week as the average of the last few weeks."""
    return mean(history[-window:])


def smooth(history, alpha):
    """Simple exponential smoothing: nudge a running level towards each week.

    alpha near 1 trusts the newest week; alpha near 0 trusts the long run.
    """
    level = history[0]
    for value in history[1:]:
        level = alpha * value + (1 - alpha) * level
    return level


def choose_alpha(values, start, end):
    """Pick the smoothing factor with the smallest average miss in start..end-1.

    Nothing at or after `end` is read, so evaluation weeks cannot influence it.
    """

    def miss(alpha):
        return mean(
            abs(values[t] - smooth(values[:t], alpha)) for t in range(start, end)
        )

    return min(ALPHAS, key=miss)


def diebold_mariano(rule_errors, model_errors):
    """Two-sided test: is the gap in absolute error larger than chance?

    Uses the Harvey, Leybourne and Newbold small-sample correction and a
    Student t distribution with n - 1 degrees of freedom. Forecasts look one
    week ahead, so the variance needs no autocovariance terms.
    Returns (statistic, p). A positive statistic favours the model.
    """
    gaps = [abs(r) - abs(m) for r, m in zip(rule_errors, model_errors, strict=True)]
    n = len(gaps)
    centre = mean(gaps)
    variance = sum((g - centre) ** 2 for g in gaps) / n
    if variance == 0:
        return 0.0, 1.0 if centre == 0 else 0.0
    correction = sqrt((n - 1) / n)
    statistic = correction * centre / sqrt(variance / n)
    return statistic, float(2 * student_t.sf(abs(statistic), n - 1))


def holm(p_values):
    """Holm adjustment: running many tests raises the bar for each one."""
    order = sorted(range(len(p_values)), key=lambda i: p_values[i])
    adjusted, highest = [0.0] * len(p_values), 0.0
    for position, i in enumerate(order):
        highest = max(highest, min(1.0, p_values[i] * (len(order) - position)))
        adjusted[i] = highest
    return adjusted


def coverage_limits(n, target=0.8, tail=0.05):
    """Smallest and largest hit counts that a true 80% range makes plausible.

    A count outside these limits has under a 5% chance on that side.
    """
    low = next(k for k in range(n + 1) if binom.cdf(k, n, target) >= tail)
    high = next(k for k in range(n, -1, -1) if binom.sf(k - 1, n, target) >= tail)
    return low, high


def judge_range(inside, n):
    low, high = coverage_limits(n)
    if inside < low:
        return "too narrow"
    if inside > high:
        return "too wide"
    return "about right"
