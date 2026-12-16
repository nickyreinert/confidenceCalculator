const SIGNIFICANCE_HELP = {
  tooltip: '95% confidence means accepting a 5% false-alarm risk when no real effect exists: this is alpha (0.05). A p-value below alpha is statistically significant. With more variants, alpha is divided between comparisons.',
  deep: `<p>For one variant, a target of <strong>95% confidence</strong> sets the false-alarm threshold (alpha) at 5%. A <strong>p-value</strong> below 0.05 is statistically significant. Equivalently, <strong>calculated confidence</strong> (1 − p) must exceed 95%. With multiple variants, compare each result with its adjusted target. Neither percentage tells you the chance of winning.</p>`,
};

// Each entry: id, tooltip, deep (full HTML for sidebar body)
const CONCEPTS = {
  calculatedConfidence: {
    label: 'Calculated confidence',
    tooltip: 'Calculated confidence = 1 − p. It must exceed the target for this comparison. It does not give the probability of winning.',
    deep: `
      <p>We call <strong>1 − p</strong> calculated confidence so you can compare two percentages. For example, a p-value of 0.04 gives <strong>96%</strong> calculated confidence.</p>
      <p>With one variant, 96% exceeds a 95% target. With two variants and the same overall target, each comparison needs more than 97.5%. The decision uses unrounded values.</p>
      <p>Check uplift for direction. In a two-sided test, a large decrease can also give 96%. This percentage does not tell you how likely the variant is to win.</p>
    `
  },
  confidence: {
    label: 'Target confidence',
    tooltip: 'The long-run coverage of newly calculated intervals, not a probability that the variant wins. 95% confidence matches α = 5%.',
    deep: `
      <p>Raising the target widens the uplift interval for the same data. The observed uplift and calculated confidence stay the same. With a fixed target and similar conversion rates, more independent visitors usually narrow the interval.</p>
      <p>Repeat the experiment and calculate a NEW interval each time. About 95 out of 100 intervals constructed using a 95% confidence method would contain the TRUE effect, which could be positive, negative, or zero.</p>
      <p>Coverage concerns different intervals across experiments with a fixed true effect, not 95% of future results falling inside today's interval. It is not a 95% probability the variant wins or the measured uplift will repeat.</p>
      <p>For matching tests and intervals, a 95% confidence level corresponds to significance level α = 5%. Choose the target before you examine the results.</p>
      <p>The binary score interval inverts a two-sample score test for a rate ratio. For sparse results, Fisher’s exact test supplies a p-value and the score interval is withheld. Count metrics instead use a delta-method interval from visitor-level variances, so endpoints need not match the mean-difference test decision exactly. Multiple comparisons use the same Bonferroni-adjusted α. A one-sided increase test uses a lower bound.</p>
      <h4>Common thresholds</h4>
      <ul>
        <li><strong>90%</strong> - exploratory tests, low-stakes decisions</li>
        <li><strong>95%</strong> - standard for most product A/B tests</li>
        <li><strong>99%</strong> - high-stakes changes, pricing, legal-adjacent decisions</li>
      </ul>
    `
  },
  inputs: {
    label: 'Input requirements',
    tooltip: 'Use whole, non-negative counts and at least one visitor per group.',
    deep: `<p>Use whole, non-negative counts and at least one visitor in each group. Complete all visitor and conversion fields before calculating a result. In binary mode, conversions cannot exceed visitors; switch to count mode for repeated events per visitor.</p>`
  },
  metricMode: {
    label: 'Binary and count metrics',
    tooltip: 'Choose Binary for at most one conversion per visitor, or Count per visitor for repeatable events.',
    deep: `<p><strong>Binary</strong> is the default and requires conversions ≤ visitors. The calculator reports an input error rather than silently changing the statistical model.</p>
      <p><strong>Count per visitor</strong> compares group means with <code>SE² = s₁²/n₁ + s₂²/n₂</code>. With separate visitor SDs, it uses Welch’s t-test. A shared SD assumes the same spread in all groups. The relative-uplift interval (a ratio of means) uses the delta method. A missing SD blocks p-values, intervals, power, projections and deep-dive results rather than substituting an assumed variance.</p>
      <p>Spreadsheet totals switch to count mode because aggregate visitor and event totals do not include visitor-level spread. Enter a visitor SD per group or calculate it from visitor counts or frequencies.</p>`
  },
  sdPerVisitor: {
    label: 'SD per visitor',
    tooltip: 'How much conversion counts vary across visitors. Use a separate SD per group when spread differs.',
    deep: `<p>Enter a visitor SD in each group for Welch’s test. A shared SD assumes comparable spread across all visitors in the test. The square of each SD is the visitor variance. The sample SD uses <code>n − 1</code> and is itself an estimate.</p>
      <p>Paste a list including visitors with zero conversions, or paste visitor frequencies for exact counts. Partial samples are accepted with a warning. A representative sample can estimate the spread. Selecting visitors by how often they converted can bias the estimate.</p>
      <p>In <strong>Daily averages</strong>, paste one conversions-per-visitor value per day, including decimals. <strong>Close &amp; use daily SD</strong> saves the result in the main SD field as <strong>SD across days</strong>. Daily averages omit the variation among visitors within each day. Count-mode test results require an SD at the visitor level.</p>`
  },
  interval: {
    label: 'Uplift confidence interval',
    tooltip: 'Uncertainty around relative uplift. Zero means no change; an interval crossing zero is not significant.',
    deep: `
      <p>The point estimate is the observed relative uplift. The interval describes its uncertainty, not a guaranteed range for future results.</p>
      <p>For binary metrics, a two-sided interval excluding zero matches a significant result. Count-metric intervals use the delta method and can differ slightly from the mean-difference test. A one-sided increase test shows a lower bound with no upper limit. Not significant does not mean no effect.</p>
      <p>Across repeated experiments, a 95% method produces intervals containing the true effect about 95% of the time. This is not a 95% probability the variant wins.</p>
      <p>With multiple variants, the displayed level is Bonferroni-adjusted per comparison; the selected level applies to the family. Zero control conversions make relative uplift and its interval undefined; the absolute difference and test remain available.</p>
      <p>Binary intervals use a two-sample score approximation. Count-per-visitor intervals use a delta-method approximation from the visitor-level variances. Sparse samples, zero means and correlated observations need caution.</p>
    `
  },
  pvalue: {
    label: 'p-value',
    tooltip: 'If there were no real effect, how often would a difference at least this extreme occur? Lower p-values mean stronger evidence. Compare with the significance level (alpha).',
    deep: `
      <p>Suppose the variant and control really convert at the same rate. For a two-sided test, <strong>p = 0.04</strong> means that about 4% of repeated tests under that assumption would give a test statistic at least as extreme in either direction.</p>
      <p><strong>Calculated confidence (1 − p) = 96%</strong> expresses the same result on a scale where larger values mean stronger evidence against equal rates. It does not tell you the probability of winning. A large decrease can also give 96%.</p>
      <p>At 95% overall confidence, one comparison needs p below 0.05, so 0.04 qualifies. With two comparisons each needs p below 0.025, so the same 0.04 falls short. Choose your rule before looking at results.</p>
      <p>The projected p-value follows one scenario starting with the data collected so far. The crossing estimates when p would fall below α if the observed difference and assumed traffic continue. Decide in advance when to evaluate the test.</p>
      <h4>Different names, different jobs</h4>
      <ul>
        <li><strong>p-value:</strong> the result calculated from visitors, conversions and test direction. Changing target power or confidence level does not change it.</li>
        <li><strong>Significance level (alpha):</strong> the cutoff for calling a result statistically significant. A 95% confidence level sets this to 0.05; multiple variants divide that cutoff between comparisons.</li>
        <li><strong>Confidence level:</strong> the chosen long-run coverage of the interval, not a measured probability of winning.</li>
        <li><strong>Confidence interval:</strong> the uncertainty range around uplift. For binary metrics, a matching two-sided score interval excludes zero exactly when the p-value is below the threshold; count metrics use a delta-method approximation.</li>
      </ul>
      <p><strong>Very small values:</strong> we show <code>p-value &lt; 0.000001</code> rather than rounding to zero or using scientific notation. Several different inputs can all fall below this display limit. The calculation still uses the unrounded value.</p>
      <p><strong>Chart scales:</strong> linear uses equal numerical steps. Logarithmic spreads out small p-values; values below 0.000001 sit at the chart floor, but tooltips still report them as below the display limit. Both scales show the same test result. Lower is stronger evidence, not a smaller uplift.</p>
      <p>IF there is NO REAL EFFECT, a 5% significance level means about 5 out of 100 comparable experiments would falsely report a statistically significant difference. This error rate requires a preplanned test, not repeatedly checking and stopping at significance.</p>
      <h4>Common misconceptions</h4>
      <ul>
        <li>p-value is <strong>not</strong> the probability the variant is better.</li>
        <li>p &lt; 0.05 does <strong>not</strong> mean the effect is large or meaningful.</li>
        <li>A high p-value does not prove the null is true - it just means you lack evidence.</li>
      </ul>
    `
  },
  nullhypothesis: {
    label: 'Null Hypothesis (H₀)',
    tooltip: 'The bookkeeping baseline: the test has no real effect on conversion rate.',
    deep: `
      <p>The null hypothesis says: <em>"The test will have no effect on the conversion rate."</em></p>
      <p>Your goal is to find enough evidence to reject it. Statistics does not prove the null hypothesis wrong with absolute certainty; it measures how unlikely your data would be if the null hypothesis were true.</p>
      <p>Failing to reject it does not prove the variant has no effect. It only means your data is not strong enough to rule out chance yet - maybe the effect is small, maybe you need more visitors, maybe nothing is going on.</p>
    `
  },
  althypothesis: {
    label: 'Test Type / Alternative Hypothesis',
    tooltip: 'One-tailed checks one direction. Two-tailed checks both increase and decrease.',
    deep: `
      <p>The alternative hypothesis says: <em>"The test will have an effect on the conversion rate."</em></p>
      <p>A test can have two effects: the conversion rate can increase or decrease. A <strong>two-tailed</strong> test assumes both directions are possible.</p>
      <p>A <strong>one-tailed</strong> test checks only the chosen direction. It can detect an increase with less data, but a decrease will not count as a significant result in this increase-only test.</p>
      <p>Use one-tailed only when you can honestly commit to one direction before the test starts.</p>
    `
  },
  zscore: {
    label: 'Z-Score',
    tooltip: 'The z-score measures signal relative to noise and is converted to the p-value. For one variant in a two-sided test, an absolute z-score above about 1.96 gives a p-value below 0.05.',
    deep: `
      <p>The z-score measures how many standard errors the observed difference sits away from zero.</p>
      <p>Formula: <code>z = (p₂ − p₁) / SE</code>, where binary metrics use the pooled standard error and count metrics use each group's visitor-level variance.</p>
      <p>The further z is from zero, the less likely the result is due to chance:</p>
      <ul>
        <li><strong>|z| ≥ 1.645</strong> → 90% confidence (two-tailed)</li>
        <li><strong>|z| ≥ 1.960</strong> → 95% confidence (two-tailed)</li>
        <li><strong>|z| ≥ 2.576</strong> → 99% confidence (two-tailed)</li>
      </ul>
      <p>A negative z means the variant performed <em>worse</em> than control.</p>
    `
  },
  uplift: {
    label: 'Uplift / Lift',
    tooltip: 'Expected or observed relative change in conversion rate. +10% uplift is not +10 percentage points.',
    deep: `
      <p>Uplift is the expected or observed change in conversion rate. This calculator reports it as a <strong>relative</strong> change:</p>
      <p><code>uplift = (variant rate − control rate) / control rate</code></p>
      <p>Example: control converts at 5%, variant at 5.5%.<br>
      Absolute difference = 0.5 pp. Relative uplift = +10%.</p>
      <p>Always check both: a 50% relative uplift from 0.2% to 0.3% is commercially very
      different from 50% uplift from 10% to 15%.</p>
      <p>This calculator shows <strong>relative uplift</strong> in the main results and
      <strong>absolute difference (pp)</strong> as a secondary metric.</p>
    `
  },
  power: {
    label: 'Statistical Power',
    tooltip: 'IF a real effect of the SPECIFIED SIZE exists, how often would comparable tests detect it? Power is not the probability the observed result is correct.',
    deep: `
      <p>IF a real effect of the SPECIFIED SIZE exists, 80 out of 100 comparable experiments would detect it as statistically significant at 80% power.</p>
      <p>The power target can fall later than the projected p-value crossing. The crossing follows one path using the observed effect. The power calculation asks how many visitors you need to detect the planned effect reliably across repeated tests.</p>
      <p>Choose a separate, relevant effect size for planning. Power calculated from today's observed uplift is not independent evidence that the result is correct. The calculator never automatically copies observed uplift into this assumption.</p>
      <p>Power concerns false negatives conditional on an assumed effect. Significance level α concerns false positives when the true effect is zero. Neither is the probability that today's decision is right.</p>
      <p>Count-mode power uses visitor SDs. Set the planning baseline and split for the target design. Enter expected new visitors per day to estimate duration.</p>
      <p><code>Power = 1 − β</code>, where β is the Type-II error rate. At <strong>80% power</strong>, you still miss the assumed real effect 20% of the time.</p>
      <p>Power is not part of the p-value calculation for the observed result. It helps you estimate before the test starts how many visitors are needed to reliably detect an effect.</p>
      <p>Sufficient power does not establish sufficient calendar duration. Plan business cycles and a stopping rule in advance; do not repeatedly check and stop when significance appears.</p>
      <h4>Power depends on</h4>
      <ul>
        <li>The true effect size (bigger effect → easier to detect)</li>
        <li>Your sample size (more visitors → more power)</li>
        <li>Your significance threshold α (stricter threshold → less power)</li>
      </ul>
    `
  },
  bonferroni: {
    label: 'Bonferroni Correction',
    tooltip: 'More variants mean more chances to find a lucky winner. Bonferroni divides α by the number of comparisons.',
    deep: `
      <p>If you compare multiple variants against one control group, the chance of seeing at least one seemingly significant result purely by chance increases.</p>
      <p>The <strong>Bonferroni correction</strong> reduces that Type-I error risk by dividing the significance level α by the number of comparisons:</p>
      <p><code>α_adjusted = α / number_of_variants</code></p>
      <p>For example, selecting <strong>99.99%</strong> confidence with two variants gives each interval <strong>99.995%</strong> confidence. The extra digit is the multiple-variant adjustment, not a change to your sidebar selection or an added zero.</p>
      <p>The adjusted significance level is then used instead of the original one when evaluating each variant. That makes statistical significance harder to reach for everyone.</p>
      <p>It is conservative and can miss real effects, but it is straightforward and easy to explain. When you have only one variant, no correction is applied.</p>
    `
  },
  chartScale: {
    label: 'Chart scale',
    tooltip: 'Choose a scale for this chart. Linear uses equal steps. Logarithmic spreads out small p-values.',
    deep: `<p><strong>Linear</strong> uses equal numerical steps. <strong>Logarithmic</strong> spreads out small p-values, making differences near zero easier to see.</p><p>Each p-value chart has its own scale switch. Both scales plot the same p-values. On a logarithmic chart, values below 0.000001 sit at the chart floor, and tooltips label them as below the display limit.</p>`,
  },
  testName: {
    label: 'Test name and conversion description',
    tooltip: 'Use the pipe symbol (|) after the test name to label the conversion fields. Example: Checkout test | Completed orders.',
    deep: `<p>Enter the test name as usual. To label the conversion metric in the control and variant inputs, add a vertical bar and a description: <code>Checkout test | Completed orders</code>.</p><p>The text before the bar names the test. The text after it appears as <strong>Conv.: Completed orders</strong> on both groups. The full value is retained in shared links.</p>`,
  },
  splitStability: {
    label: 'Split stability',
    tooltip: 'Checks if every week got roughly the same split as your totals. A split that moves over time can make the totals mislead.',
    deep: `
      <p>Your totals have a split - say 50/50 or 10/90. The daily data shows if that split held up week by week.</p>
      <p>Small ups and downs are normal. The check only warns when the changes are both too big to be chance <em>and</em> at least 2 percentage points.</p>
      <h4>Why it matters</h4>
      <p>Say control gets most visitors in a strong sales week and the variant gets most in a weak one. Then the variant looks worse - not because of the change you made, but because of <em>when</em> its visitors came.</p>
      <h4>Common causes</h4>
      <ul>
        <li>The split was changed while the test was running</li>
        <li>Tracking broke for one group on some days</li>
        <li>Bots or a campaign landing in one group</li>
      </ul>
      <p>If the split changed, look at the traffic chart and judge the period with a steady split on its own.</p>
    `
  },
  recentTraffic: {
    label: 'Daily traffic summary',
    tooltip: 'Average daily visitors in the selected window. This may include returning visitors.',
    deep: `<p>The summary averages the daily visitor counts across your selected window. Where earlier days are available, it leaves out the current partial day.</p><p>For projections, enter the expected number of <strong>new visitors per day</strong>. A visitor who returns tomorrow still belongs to the same test cohort.</p>`
  }
};

for (const id of ['confidence', 'interval', 'pvalue', 'nullhypothesis', 'althypothesis', 'zscore', 'uplift', 'power', 'bonferroni', 'chartScale']) {
  CONCEPTS[id].tooltip = `${SIGNIFICANCE_HELP.tooltip} ${CONCEPTS[id].tooltip}`;
  CONCEPTS[id].deep = SIGNIFICANCE_HELP.deep + CONCEPTS[id].deep;
}
