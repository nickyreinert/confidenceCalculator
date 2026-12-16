// Each entry: id, tooltip, deep (full HTML for sidebar body)
const CONCEPTS = {
  calculatedConfidence: {
    label: 'Calculated confidence',
    tooltip: 'Compare this percentage with the target on the card. Check uplift to see whether the variant did better or worse.',
    deep: `
      <p><strong>Did it clear the target?</strong> With one variant, 96% clears a 95% target. With two variants, the same overall target requires more than 97.5% for each.</p>
      <p><strong>Where does 96% come from?</strong> We display 1 − p as a percentage. A p-value of 0.04 gives 96%. Changing your target leaves this number alone.</p>
      <p><strong>Check the direction.</strong> A large drop can also score 96% in a two-sided test. This percentage does not tell you the chance of winning.</p>
    `
  },
  confidence: {
    label: 'Target confidence',
    tooltip: 'Choose the target before testing. Raising it widens the interval and makes a win harder to declare.',
    deep: `
      <p><strong>How costly would a false win be?</strong> At 95%, if nothing changes, the test allows a false alarm in up to about 5 out of 100 planned experiments. Choose a higher target if that risk is too high.</p>
      <p><strong>More variants?</strong> Keep your overall target. The calculator raises the target for each comparison automatically.</p>
      <p><strong>Small control group?</strong> Plan for more visitors. Lowering the target just to get a win increases the risk of a false alarm.</p>
    `
  },
  distribution: {
    label: 'Traffic distribution',
    tooltip: 'Every variant shares the control. A small control group makes each comparison less precise. Keep your confidence target.',
    deep: `
      <p><strong>Imagine a 10 / 45 / 45 split.</strong> Out of 1,000 visitors, only 100 tell you how the control performs. Both groups of 450 rely on those same 100 people.</p>
      <p><strong>Was that intentional?</strong> A planned random split can be uneven. If you expected equal shares, check how visitors were assigned and counted before trusting the result.</p>
      <p><strong>Planning a test?</strong> Compare 10 / 45 / 45 with 1 / 1 / 1 under Planned traffic split. Keep the target fixed and compare the required visitors. For an ongoing test, use actual counts.</p>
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
    tooltip: 'A wider interval leaves more room for uncertainty. If it spans zero, both a gain and a loss fit the data.',
    deep: `
      <p><strong>Read the endpoints.</strong> An interval from −2% to +8% leaves room for a small loss or a gain. Zero means no change.</p>
      <p><strong>Raise the target</strong> and the same data give a wider range. At 95% confidence, about 95 in 100 intervals from repeated tests would contain the true uplift.</p>
      <p><strong>Add more visitors</strong> and the range usually narrows if rates stay similar. A small control group can keep it wide.</p>
      <p>For two-sided binary score tests, the interval excludes zero when calculated confidence clears the target. Count metrics use an approximation that can differ. An increase-only test shows a lower bound.</p>
    `
  },
  pvalue: {
    label: 'p-value',
    tooltip: 'If there were no real difference, how often would we see a result this extreme or more extreme?',
    deep: `
      <p><strong>Imagine the versions perform equally.</strong> A two-sided p-value of 0.04 means about 4 in 100 comparable tests would show a result at least this extreme in either direction.</p>
      <p><strong>Compare with the cutoff.</strong> At 95% target confidence, p must be below 0.05 for one variant or below 0.025 for each of two variants. We use unrounded values.</p>
      <p><strong>Check the uplift too.</strong> Even a tiny improvement can produce a very small p-value with enough visitors. Decide in advance when to evaluate the result.</p>
    `
  },
  nullhypothesis: {
    label: 'Null Hypothesis (H₀)',
    tooltip: 'Start by assuming the control and variant perform equally.',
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
    tooltip: 'How big is the difference compared with ordinary random variation? Values farther from zero give stronger evidence.',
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
    tooltip: 'Going from 10% to 11% conversion is a 10% uplift, or one percentage point.',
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
    label: 'Statistical power',
    tooltip: 'If the improvement you care about is real, how often will your test detect it?',
    deep: `
      <p><strong>80% power</strong> means about 80 out of 100 similar tests would detect the improvement you planned for.</p>
      <p><strong>Pick the smallest improvement worth acting on.</strong> Smaller changes, higher confidence targets and a small control group usually require more visitors.</p>
      <p><strong>Plan the duration.</strong> Enter your traffic split and daily new visitors. The calculator plans for the comparison that needs the most traffic. Decide when to stop before looking at results.</p>
    `
  },
  bonferroni: {
    label: 'Comparing multiple variants',
    tooltip: 'More comparisons give chance more ways to produce a winner. We adjust each target automatically.',
    deep: `
      <p><strong>One control, two variants.</strong> You have two chances to find a difference by luck. Both variants are compared with the same control.</p>
      <p><strong>Keep your overall target.</strong> At 95%, the Bonferroni correction divides the 5% false-alarm allowance between the two comparisons. Each gets 2.5%, giving a target of 97.5%.</p>
      <p><strong>Traffic shares affect precision.</strong> A smaller control group can mean you need more visitors. It does not change this adjustment.</p>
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
