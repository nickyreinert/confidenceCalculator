# Confidence Calculator

Compare A/B test results, see how each version is doing, and plan what to test next.

New sessions start with one control and one variant, calculation details off, and planning inputs, power charts and deep dive hidden. The p-value charts remain visible with planning off. Shared links retain their explicit settings. Uplift intervals use a number line with a zero marker, observed-effect point and endpoint labels; explanations are available through the `?` buttons.

The header controls stay visible while scrolling. Give the test a **Test name** above Overall Visitors to include it in the share URL and browser-tab title. Add `| Conversion description` after the test name to relabel the control and variant conversion fields, for example `Checkout test | Completed orders`. Use **Duplicate test** beside the name to open an editable copy of the current setup in a new tab. The new-tab button in the header opens a fresh calculator. Names and chart-scale preferences round-trip in shared links. The tab uses a custom unicorn favicon.

Tab and Shift+Tab select the full contents of editable fields, ready to replace. Clicking a field still places the caret normally.

[**Open the calculator →**](https://confidence.nickyreinert.de)

![The calculator comparing a control with a variant](assets/confidence-calculator.jpg)

## What it does

- Compares visitors and conversions for your control and test versions
- Explicitly selects **Binary** (default) or **Count per visitor** metrics
- Shows conversion rates, observed relative uplift, its confidence interval, p-value and significance decision together
- Separates the assumed relevant effect for power from the observed uplift
- Estimates how many visitors you may need and charts your projections
- Imports data pasted from a spreadsheet or report
- Shares your test setup with a link
- **Deep dive:** paste daily numbers to see how the test developed and catch common problems
- **Quick tour:** press **?** in the header for a short walk-through

## Try sample data

Use the fictional [sample data](demo-data.csv) to try an A/B test:

1. Open the calculator and choose **Import**.
2. Copy the contents of `demo-data.csv` and paste them into the box.
3. Choose the control row if needed, then select **Apply**.

## Projections

Each p-value chart has its own **Linear / Logarithmic** switch. Shared links retain both selections.

Both p-value charts start their timeline at day 1 and start the projection at the current measured day. The scenario chart varies only the future effect. The p-value crossing follows the observed effect under the traffic assumptions. The power target estimates when the planned design can detect its assumed effect at the selected probability.

![Charts showing confidence over time and traffic sensitivity](assets/projections.jpg)

## Deep dive

Turn on **Deep dive** and import one row per group and day, for example an Adobe Workspace table with *Experience → Day*. Daily charts and breakdowns describe traffic and observed uplift per visitor-day. Returning visitors can count on multiple days.

For the main A/B test, include an undated, deduplicated full-period row for each group or enter those totals separately. The importer leaves the main counts blank where it has only daily rows. Try the [daily sample data](demo-daily.csv) to see the descriptive charts.

## Statistical method

Relative uplift is `variant mean / control mean - 1`; absolute difference is reported separately in percentage points. The point estimate is not a guaranteed or repeatable outcome.

For binary outcomes, the relative confidence interval inverts the two-sample score test for a rate ratio `r`. Fit the nuisance control probability under `p_variant = r * p_control` by constrained maximum likelihood:

```text
B = n_control + c_variant + r * (n_variant + c_control)
p = 2 * (c_control + c_variant) /
	(B + sqrt(B^2 - 4*r*(n_control+n_variant)*(c_control+c_variant)))
V(r) = r*p*(1-r*p)/n_variant + r^2*p*(1-p)/n_control
Z(r) = (observed_variant_rate - r*observed_control_rate) / sqrt(V(r))
```

Numerical bisection locates the rate-ratio endpoints at `Z(r) = +/- normal_quantile(1-alpha/2)`; subtracting one gives relative-uplift endpoints. At `r = 1`, this is the pooled two-proportion z-test already used by the calculator. Therefore a two-sided interval excludes zero exactly when the matching test rejects at `p < alpha` (apart from floating-point tolerance at the boundary). The selected confidence level sets alpha. For multiple variants, both test and interval use Bonferroni `alpha / number_of_variants`; the interval label shows the adjusted per-comparison level, with the selected family level alongside it.

Open Target confidence help to see the overall significance level and the cutoff for each comparison. Calculation details show the raw p-value. The card leads with **calculated confidence**, our shorthand for `1 − p`. For example, p = 0.04 gives 96%. At 95% overall confidence with two variants, each comparison requires p < 0.025, equivalently 1 − p > 97.5%. The 96% describes the same test statistic on a reversed scale and gives no probability of winning. Decisions use unrounded values.

One-tailed tests are explicitly for an **increase**, selected in advance: `p = 1 - Phi(z)`, with a matching one-sided lower bound and unbounded upper endpoint. A negative observed effect is not declared a one-sided win or loss.

**Binary** is the default and requires conversions not to exceed visitors. Such input produces an explicit error; the calculator never silently changes models.

For **Count per visitor**, the mean is events divided by visitors. Enter a visitor SD for each group to use Welch's t-test and a delta-method interval for relative uplift. The standard error of the difference is `sqrt(s_control²/n_control + s_variant²/n_variant)`. The delta method for the ratio `r = mean_variant / mean_control` uses:

```text
Var(r) ≈ s_variant² / (n_variant · mean_control²) +
         r² · s_control² / (n_control · mean_control²)
```

With only a shared SD, the calculator uses a common variance and a normal approximation. Once any group has its own SD, each comparison requires a control SD and a variant SD. Legacy shared links remain compatible.

In **Calculate SD → Individual visitors**, paste counts including zeros. An incomplete list can supply a sample SD. The warning stays visible because an export selected by outcome can bias the estimate. The main test still uses the full-period visitors and conversions. In **Frequencies**, use one row per exact conversion count and include the zero bucket. Paste a single frequency column for the selected group or one column per group (control first, variants in calculator order). This computes the same sample SD as expanded rows. In **Daily averages**, closing with a valid result stores the day-to-day SD separately from visitor-level inference.

For sparse binary results, Fisher's exact test supplies the p-value when any expected cell of the two-by-two table is below five. The relative score interval is withheld in those cases. A zero control mean makes relative uplift undefined.

**Planning** uses a baseline rate (or mean per visitor), relevant relative effect, allocation by group, and expected new visitors per day. A blank baseline or split uses the valid observed values, and a blank traffic input uses full-period visitors divided by elapsed days. The approximate normal power calculation sizes every control-versus-variant comparison at the Bonferroni-adjusted threshold. Calendar duration is a separate estimate. Future p-value charts illustrate conditional scenarios and use a fixed-horizon test, which requires a prespecified stopping rule.

Very small p-values display as **< 0.000001**, never a rounded zero or scientific notation. Normal tail probabilities are evaluated directly, avoiding cancellation from subtracting a near-one CDF. Decisions use the unrounded p-value. The **significance level (alpha)** is set by the selected confidence level and adjusted for multiple variants; it is not the measured p-value. For one variant, 95% confidence sets alpha to 0.05 (5%). A measured p-value below alpha is statistically significant. A small shared control group typically reduces precision for all comparisons. Use the planned traffic split to estimate the additional visitors needed at the same target. Raising **target confidence** widens the interval for the same data. Calculated confidence stays fixed. Neither percentage measures the probability of winning.

## Regression tests

Open [tests.html](tests.html) through the same static host as the calculator, or serve this directory with `python3 -m http.server 8000` and visit `http://localhost:8000/tests.html`. No build step or test dependencies are needed; the application still loads Chart.js from its existing CDN. The test page reports PASS/FAIL and sets `document.documentElement.dataset.tests` to `passed` or `failed`.

Coverage includes numerical binary interval regressions, shared count-mode variance and delta-method cases, missing-SD blocking, visitor-table validation, URL round trips for metric/shared SD inputs, legacy `disp` handling, binary overflow validation, confidence-level changes, unequal samples, Bonferroni, invalid/zero counts, one-sided direction, power and projection behavior, independent planning assumptions, visible results in compact mode, connection-first statistical help, Tab selection without changing pointer behavior, fresh-start defaults, tiny-p-value precision and display, the integrated linear/log switch across charts, compact projection summaries and named shared-link round trips. For responsive inspection, resize the test iframe or open the calculator at a mobile viewport.

**Note:** A 95% confidence method covers the fixed true effect in about 95% of newly calculated intervals over repeated experiments. It is not a 95% probability the variant wins or that today's uplift will repeat. Not significant does not establish no effect.
