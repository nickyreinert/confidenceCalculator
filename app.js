// ─────────────────────────────────────────────────────────────────────────────
// STATS HELPERS
// ─────────────────────────────────────────────────────────────────────────────

function normalCDF(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.7814779 + t * (-1.8212560 + t * 1.3302744))));
  return z > 0 ? 1 - p : p;
}

function invNorm(p) {
  const a = [-3.969683028665376e1,2.209460984245205e2,-2.759285104469687e2,1.383577518672690e2,-3.066479806614716e1,2.506628277459239];
  const b = [-5.447609879822406e1,1.615858368580409e2,-1.556989798598866e2,6.680131188771972e1,-1.328068155288572e1];
  const c = [-7.784894002430293e-3,-3.223964580411365e-1,-2.400758277161838,-2.549732539343734,4.374664141464968,2.938163982698783];
  const d = [7.784695709041462e-3,3.224671290700398e-1,2.445134137142996,3.754408661907416];
  const pL = 0.02425, pH = 1 - pL;
  let q, r;
  if (p < pL) {
    q = Math.sqrt(-2*Math.log(p));
    return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  } else if (p <= pH) {
    q = p - 0.5; r = q*q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5])*q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  } else {
    q = Math.sqrt(-2*Math.log(1-p));
    return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1);
  }
}

function isCountMode() {
  return document.querySelector('input[name="sMetric"]:checked')?.value === 'count';
}

function getSharedSd() {
  const field = document.getElementById('sdPerVisitor');
  if (!field || field.value === '' || field.dataset.source === 'daily') return NaN;
  const value = Number(field.value);
  return Number.isFinite(value) && value >= 0 ? value : NaN;
}

function sharedSdStatus() {
  const field = document.getElementById('sdPerVisitor');
  if (!field?.value) return 'missing';
  if (field.dataset.source === 'daily') return 'daily';
  return Number.isFinite(getSharedSd()) ? 'valid' : 'invalid';
}

function setSdValue(value, source = 'visitor', groupId, sampleSize) {
  const field = document.getElementById(groupId ? `${groupId}-sd` : 'sdPerVisitor');
  field.value = value;
  field.dataset.source = source;
  if (sampleSize) field.dataset.sampleSize = sampleSize;
  else delete field.dataset.sampleSize;
}

function onManualSdInput(field) {
  field.dataset.source = 'visitor';
  delete field.dataset.sampleSize;
  recalc();
}

function groupVariance() {
  const sd = getSharedSd();
  return sd * sd;
}

function hasGroupSds() {
  return allGroupIds().some(id => document.getElementById(`${id}-sd`).value !== '');
}

function comparisonVariances(variantId) {
  const shared = document.getElementById('sdPerVisitor');
  if (!variantId || !hasGroupSds()) {
    return { control: groupVariance(), variant: groupVariance(), sampled: !!shared.dataset.sampleSize };
  }
  const control = document.getElementById('ctrl-sd');
  const variant = document.getElementById(`${variantId}-sd`);
  const variance = field => field.value !== '' && Number(field.value) >= 0 ? Number(field.value) ** 2 : NaN;
  return {
    control: variance(control), variant: variance(variant), separate: true,
    controlSample: Number(control.dataset.sampleSize), variantSample: Number(variant.dataset.sampleSize),
    sampled: !!(control.dataset.sampleSize || variant.dataset.sampleSize),
  };
}

function rateVariance(p) {
  return p * (1 - p);
}

function metricInputsValid(variantId) {
  if (!isCountMode()) return true;
  const usable = id => {
    const variance = comparisonVariances(id);
    return Number.isFinite(variance.control) && Number.isFinite(variance.variant);
  };
  return variantId ? usable(variantId) : variants.length ? variants.every(vr => usable(vr.id)) : usable();
}

let legacyDispIgnored = false;

function updateMetricModeUI() {
  const count = isCountMode();
  const sdStatus = sharedSdStatus();
  const daily = sdStatus === 'daily';
  document.querySelectorAll('.count-only').forEach(el => { el.hidden = !count; });
  document.querySelectorAll('.metric-mean-label').forEach(label => {
    label.textContent = count ? 'Mean / visitor' : 'Rate';
  });
  document.getElementById('sdValueLabel').textContent = daily ? 'SD across days' : 'Shared SD per visitor';
  document.getElementById('sdSourceHint').hidden = !daily;
  const field = document.getElementById('sdPerVisitor');
  if (daily) field.setAttribute('aria-describedby', 'sdSourceHint');
  else field.removeAttribute('aria-describedby');
  document.getElementById('sdRequiredMessage').textContent = daily
    ? `SD across days: ${Number(field.value).toPrecision(6)}. A/B test results require an SD per visitor.`
    : 'Enter an SD per visitor for each group, or a shared SD if the groups have similar spread.';
  document.getElementById('sdRequiredAlert').hidden = !count || metricInputsValid();
  document.getElementById('sdSampleAlert').hidden = !count || !variants.some(vr => comparisonVariances(vr.id).sampled);
  const legacyAlert = document.getElementById('legacyDispAlert');
  if (legacyAlert) legacyAlert.hidden = !legacyDispIgnored;
}

function setMetricMode(mode) {
  document.querySelector(`input[name="sMetric"][value="${mode === 'count' ? 'count' : 'binary'}"]`).checked = true;
  updateMetricModeUI();
  recalc();
}

function zTest(n1, c1, n2, c2, variantId) {
  if (!(n1 > 0) || !(n2 > 0) || c1 < 0 || c2 < 0) return { z: NaN, p1: NaN, p2: NaN, pp: NaN, se: NaN, count: isCountMode() };
  const p1 = c1/n1, p2 = c2/n2;
  const pp = (c1+c2)/(n1+n2);
  const count = isCountMode();
  if (count) {
    const variance = comparisonVariances(variantId);
    const v1 = variance.control / n1, v2 = variance.variant / n2;
    const se = Math.sqrt(v1 + v2);
    if (!Number.isFinite(se)) return { z: NaN, p1, p2, pp, se, count };
    if (!(se > 0)) return { z: p1 === p2 ? 0 : NaN, p1, p2, pp, se, count };
    const df1 = (variance.controlSample || n1) - 1, df2 = (variance.variantSample || n2) - 1;
    const degrees = variance.separate && df1 > 0 && df2 > 0 ? (v1 + v2) ** 2 / (v1 ** 2 / df1 + v2 ** 2 / df2) : null;
    return { z: (p2 - p1) / se, p1, p2, pp, se, count, degrees, variance };
  }
  if (c1 > n1 || c2 > n2) return { z: NaN, p1, p2, pp, se: NaN, count };
  const se = Math.sqrt(rateVariance(pp)*(1/n1+1/n2));
  if (!(se > 0)) return { z:0, p1, p2, pp, se, count };
  return { z:(p2-p1)/se, p1, p2, pp, se, count };
}

function pFromZ(z, tails) {
  return Math.max(0, Math.min(1, tails === 1 ? normalCDF(-z) : 2 * normalCDF(-Math.abs(z))));
}

function observedTest(n1, c1, n2, c2, tails, variantId) {
  const test = zTest(n1, c1, n2, c2, variantId);
  if (!Number.isFinite(test.z)) return { ...test, p: null };
  if (!test.count && sparseBinary(n1, c1, n2, c2)) {
    return { ...test, p: fisherExactP(n1, c1, n2, c2, tails), method: 'fisher' };
  }
  if (test.degrees > 0) return { ...test, p: welchPValue(test.z, test.degrees, tails), method: 'welch' };
  if (test.count && comparisonVariances(variantId).separate) return { ...test, p: null };
  return { ...test, p: pFromZ(test.z, tails), method: 'normal' };
}

// ─────────────────────────────────────────────────────────────────────────────
// VARIANT STATE
// ─────────────────────────────────────────────────────────────────────────────

const COLORS = ['#2563eb','#7c3aed','#db2777','#ea580c','#16a34a'];
let variants = [];
let nextIdx = 0;

// Returns all group ids in order: control first, then variants
function allGroupIds() {
  return ['ctrl', ...variants.map(vr => vr.id)];
}

(function initTabSelection() {
  let tabbing = false;
  document.addEventListener('keydown', event => {
    tabbing = event.key === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey;
  }, true);
  document.addEventListener('pointerdown', () => { tabbing = false; }, true);
  document.addEventListener('focusin', event => {
    const field = event.target;
    if (tabbing && (field instanceof HTMLTextAreaElement ||
      field instanceof HTMLInputElement && ['text', 'number', 'search', 'url', 'email', 'tel', 'password'].includes(field.type))) {
      field.select();
    }
    tabbing = false;
  });
})();

document.getElementById('groupsGrid').addEventListener('keydown', event => {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  const suffixes = isCountMode() ? ['n', 'c', 'sd'] : ['n', 'c'];
  const fields = allGroupIds().flatMap(id => suffixes.map(suffix => document.getElementById(`${id}-${suffix}`)).filter(field => field && !field.closest('.fg')?.hidden));
  const index = fields.indexOf(event.target);
  if (index < 0) return;
  const next = fields[index + (event.shiftKey ? -1 : 1)];
  if (!next) return;
  event.preventDefault();
  next.focus();
});

// ─────────────────────────────────────────────────────────────────────────────
// TWO-WAY DISTRIBUTION / VISITORS SYNC
// ─────────────────────────────────────────────────────────────────────────────

// Magnetic snap points for the distribution knob
const SNAP_POINTS = [10, 20, 25, 30, 33, 40, 50, 60, 67, 70, 75, 80, 90];
const SNAP_RADIUS = 2; // snap if within ±2 percentage points

function snapDist(raw) {
  for (const s of SNAP_POINTS) {
    if (Math.abs(raw - s) <= SNAP_RADIUS) return s;
  }
  return raw;
}

function setKnobDisplay(id, pct) {
  if (!Number.isFinite(pct)) pct = 50;
  const knob = document.getElementById(id + '-dist');
  const label = document.getElementById(id + '-dist-val');
  if (knob) knob.value = pct;
  if (label) label.textContent = pct + '%';
}

// Called when user moves the distribution knob for a group.
// Snaps to common values, rebalances others, updates visitor counts.
function onDistKnob(changedId, rawValue) {
  const ids = allGroupIds();
  const total = parseInt(document.getElementById('sTotalVis').value) || 10000;

  let changedPct = snapDist(parseInt(rawValue) || 1);
  const maxForChanged = 100 - (ids.length - 1);
  changedPct = Math.max(1, Math.min(changedPct, maxForChanged));
  setKnobDisplay(changedId, changedPct);

  // Distribute remaining % equally among other groups
  const remaining = 100 - changedPct;
  const others = ids.filter(id => id !== changedId);
  const perOther = Math.round(remaining / others.length);
  others.forEach(id => setKnobDisplay(id, perOther));

  // Update visitor counts from distribution
  ids.forEach(id => {
    const knob = document.getElementById(id + '-dist');
    const pct = knob ? parseInt(knob.value) || 0 : 0;
    const nEl = document.getElementById(id + '-n');
    if (nEl) nEl.value = Math.round(total * pct / 100);
  });

  recalc();
}

// Alias kept for visitor-driven rebalance calls that need to update knob labels
function onDistChange(changedId) { onDistKnob(changedId, document.getElementById(changedId + '-dist')?.value || 50); }

// Called when user edits "Visitors" directly for a group.
// Recomputes that group's distribution %, then rebalances total.
function onVisitorsChange(changedId) {
  const ids = allGroupIds();
  const changedN = parseInt(document.getElementById(changedId + '-n').value) || 0;

  const othersSum = ids
    .filter(id => id !== changedId)
    .reduce((s, id) => s + (parseInt(document.getElementById(id + '-n')?.value) || 0), 0);
  const impliedTotal = changedN + othersSum;

  document.getElementById('sTotalVis').value = impliedTotal;

  ids.forEach(id => {
    const n = parseInt(document.getElementById(id + '-n')?.value) || 0;
    const pct = impliedTotal > 0 ? Math.round(n / impliedTotal * 100) : Math.round(100 / ids.length);
    setKnobDisplay(id, pct);
  });

  recalc();
}

// Called when user edits Total Daily Visitors.
// Keeps distributions, recomputes visitor counts.
function onTotalVisChange() {
  const total = parseInt(document.getElementById('sTotalVis').value) || 0;
  allGroupIds().forEach(id => {
    const knob = document.getElementById(id + '-dist');
    const pct = knob ? parseInt(knob.value) || 0 : 0;
    const nEl = document.getElementById(id + '-n');
    if (nEl) nEl.value = Math.round(total * pct / 100);
  });
  recalc();
}

function addVariant() {
  if (variants.length >= 5) { alert('Maximum 5 variants supported.'); return; }
  const letter = nextIdx < 26 ? String.fromCharCode(65 + nextIdx) : nextIdx + 1;
  const id = 'v' + nextIdx;
  const color = COLORS[variants.length];
  variants.push({ id, label:`Variant ${letter}`, color });

  const ids = allGroupIds();
  const total = parseInt(document.getElementById('sTotalVis').value) || 10000;
  const visitorsEach = Math.round(total / ids.length);
  const equalPctInt = Math.round(100 / ids.length);

  ids.forEach(gid => setKnobDisplay(gid, equalPctInt));

  // Build column: group card on top, result card placeholder below
  const col = document.createElement('div');
  col.className = 'group-col';
  col.id = 'col-' + id;
  col.innerHTML = `
    <div class="group-row" id="grp-${id}">
      <div class="group-row-header">
        <span class="group-badge badge-variant" id="badge-${id}" style="background:${color}">Variant ${letter}</span>
        <button class="btn-remove" onclick="removeVariant('${id}')">✕</button>
      </div>
      <div class="group-row-fields">
        <div class="fg dist-fg">
          <label>Distribution</label>
          <div class="knob-row">
            <input type="range" id="${id}-dist" value="${equalPctInt}" min="1" max="99" step="1" class="dist-knob" oninput="onDistKnob('${id}',this.value)" onchange="onDistKnob('${id}',this.value)">
            <span class="dist-knob-val" id="${id}-dist-val">${equalPctInt}%</span>
          </div>
        </div>
        <div class="fg">
          <label>Visitors</label>
          <input type="number" id="${id}-n" value="${visitorsEach}" min="1" class="input--key" oninput="onVisitorsChange('${id}')">
        </div>
        <div class="fg">
          <label id="${id}-conversion-label" for="${id}-c">Conversions</label>
          <input type="number" id="${id}-c" value="270" min="0" class="input--key" oninput="recalc()">
        </div>
        <div class="fg count-only" hidden>
          <label for="${id}-sd">Visitor SD</label>
          <input type="number" id="${id}-sd" min="0" step="any" oninput="onManualSdInput(this)">
        </div>
        <div class="fg">
          <label class="metric-mean-label">Rate</label>
          <div class="rate-display" id="${id}-rate" style="color:${color}">-</div>
        </div>
      </div>
    </div>
    <div class="result-card-slot" id="result-${id}"></div>`;

  // Insert before the "add" column
  const addCol = document.querySelector('.group-col--add');
  document.getElementById('groupsGrid').insertBefore(col, addCol);
  updateConversionLabels();
  updateMetricModeUI();
  nextIdx++;

  // Rebalance existing groups' visitor counts
  ids.filter(gid => gid !== id).forEach(gid => {
    const nEl = document.getElementById(gid + '-n');
    if (nEl) nEl.value = visitorsEach;
    setKnobDisplay(gid, equalPctInt);
  });

  recalc();
}

function removeVariant(id) {
  variants = variants.filter(vr => vr.id !== id);
  document.getElementById('col-' + id)?.remove();

  const ids = allGroupIds();
  const total = parseInt(document.getElementById('sTotalVis').value) || 10000;
  ids.forEach(gid => {
    setKnobDisplay(gid, Math.round(100 / ids.length));
    const nEl = document.getElementById(gid + '-n');
    if (nEl) nEl.value = Math.round(total / ids.length);
  });

  recalc();
}

function distributeEvenly() {
  const ids = allGroupIds();
  const total = parseInt(document.getElementById('sTotalVis').value) || 10000;
  const pct = Math.round(100 / ids.length);
  ids.forEach(gid => {
    setKnobDisplay(gid, pct);
    const nEl = document.getElementById(gid + '-n');
    if (nEl) nEl.value = Math.round(total / ids.length);
  });
  recalc();
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN RECALC
// ─────────────────────────────────────────────────────────────────────────────

function v(id) { return parseFloat(document.getElementById(id)?.value) || 0; }
function fmt(n, d=2) { return isFinite(n) ? n.toFixed(d) : '-'; }
function fmtPct(n) { return fmt(n*100,2)+'%'; }
function fmtMetric(n) { return isCountMode() ? fmt(n, 3) : fmtPct(n); }

function formatPValue(p) {
  if (!Number.isFinite(p)) return 'Unavailable';
  if (p < 0.000001) return '< 0.000001';
  return p.toFixed(p < 0.0001 ? 6 : 4);
}

function pValueText(p) {
  const text = formatPValue(p);
  return `p-value ${text.startsWith('<') ? '' : '= '}${text}`;
}

function calculatedConfidenceText(p) {
  if (p < 0.000001) return '> 99.9999%';
  return `${+((1 - p) * 100).toFixed(p < 0.0001 ? 4 : 2)}%`;
}

function pValueHelp() {
  return `<button type="button" class="help-btn" aria-label="About the p-value and significance" data-tooltip="${CONCEPTS.pvalue.tooltip}" onclick="openConcept('pvalue')">?</button>`;
}

function pChartIsLogarithmic(chartId) {
  return document.querySelector(`.p-chart-scale[aria-controls="${chartId}"]`).checked;
}

function plotPValue(p, logarithmic) {
  return p === null || !logarithmic ? p : Math.max(0.000001, p);
}

function pValueDatasets(datasets, logarithmic) {
  return datasets.map(dataset => ({
    ...dataset,
    data: dataset.data.map(({ x, y: p }) => ({ x, y: plotPValue(p, logarithmic), p })),
  }));
}

function pValueAxis(logarithmic) {
  return {
    type: logarithmic ? 'logarithmic' : 'linear',
    title: { display: true, text: 'p-value', font: { size: 11 } },
    min: logarithmic ? 0.000001 : 0, max: 1,
    ticks: {
      font: { size: 11 },
      ...(logarithmic ? {} : { stepSize: 0.25 }),
      callback: value => {
        const exponent = Math.log10(value);
        if (logarithmic && Math.abs(exponent - Math.round(exponent)) > 1e-8) return null;
        return Number(value).toFixed(6).replace(/\.?0+$/, '') || '0';
      },
    },
  };
}

function onPChartScaleChange(source) {
  const chart = Chart.getChart(source.getAttribute('aria-controls'));
  if (chart) {
    chart.options.scales.y = pValueAxis(source.checked);
    chart.data.datasets.forEach(dataset => {
      dataset.data.forEach(point => { point.y = plotPValue(point.p, source.checked); });
    });
    chart.update('none');
  }
  if (!_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

function testNameParts() {
  const [name = '', ...description] = document.getElementById('testName').value.split('|');
  return { name: name.trim(), conversion: description.join('|').trim() };
}

function updateConversionLabels() {
  const { conversion } = testNameParts();
  ['ctrl', ...variants.map(variant => variant.id)].forEach(id => {
    const label = document.getElementById(`${id}-conversion-label`);
    if (label) label.textContent = conversion ? `Conv.: ${conversion}` : 'Conversions';
  });
}

function updateTestName() {
  const { name } = testNameParts();
  document.title = name ? `${name} - Confidence Calculator` : 'Confidence Calculator - A/B Test Calculator';
  updateConversionLabels();
  if (!_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

function renderEffectInterval(interval) {
  if (!interval) return '<span class="effect-unavailable" aria-label="Interval unavailable" data-tooltip="The interval could not be estimated from these variance inputs; enter measured SDs when available.">-</span>';
  if (interval.uplift === null) return '<span class="effect-unavailable" aria-label="Interval undefined" data-tooltip="Relative uplift needs at least one control conversion.">-</span>';
  const { lower, upper, uplift } = interval;
  const open = !Number.isFinite(upper);
  const minimum = Math.min(0, lower, uplift);
  const maximum = Math.max(0, open ? uplift : upper);
  const span = Math.max(maximum - minimum, 0.01);
  const position = value => 8 + (value - minimum) / span * 84;
  const lowerPosition = position(lower);
  const upperPosition = open ? 96 : position(upper);
  const endpoint = value => `${value > 0 ? '+' : ''}${fmt(value * 100, 2)}%`;
  return `<div class="effect-axis${open ? ' effect-axis--open' : ''}" role="img" aria-label="Relative uplift ${endpoint(uplift)}; interval ${intervalText(interval)}" style="--zero:${position(0)}%;--lower:${lowerPosition}%;--range:${upperPosition - lowerPosition}%;--estimate:${position(uplift)}%">
    <span class="effect-axis-zero" aria-hidden="true">0%</span>
    <span class="effect-axis-range" aria-hidden="true"></span>
    <span class="effect-axis-point" aria-hidden="true"></span>
    <span class="effect-axis-labels" aria-hidden="true"><span>${endpoint(lower)}</span><span>${open ? '∞' : endpoint(upper)}</span></span>
  </div>`;
}

let chartsDirty = false;

function recalc() {
  updateMetricModeUI();
  const n1 = v('ctrl-n'), c1 = v('ctrl-c');
  const p1 = n1 > 0 ? c1/n1 : 0;
  document.getElementById('ctrl-rate').textContent = n1 > 0 && c1 >= 0 ? fmtMetric(p1) : 'Undefined';

  const targetConf = parseFloat(document.querySelector('input[name="sConf"]:checked')?.value || '0.95');
  const power      = parseFloat(document.querySelector('input[name="sPower"]:checked')?.value || '0.80');
  const tails      = parseInt(document.querySelector('input[name="sType"]:checked')?.value || '2');
  const alpha      = 1 - targetConf;
  const nVar       = variants.length;

  const adjAlpha = alpha / Math.max(1, nVar);
  const adjConf  = 1 - adjAlpha;
  const cutoff = adjAlpha.toFixed(8).replace(/0+$/, '');
  const intervalLevel = +(adjConf * 100).toFixed(5) + '%';
  const targetLabel = +(targetConf * 100).toFixed(5) + '%';
  const allowance = +(alpha * 100).toFixed(5) + '%';
  const share = +(adjAlpha * 100).toFixed(5) + '%';
  const relation = Math.abs(parseFloat(share) - adjAlpha * 100) < 1e-10 ? '=' : '≈';
  const split = `${allowance} ÷ ${nVar} comparisons ${relation} ${share} each`;
  const steps = [
    `100% − ${targetLabel} target = ${allowance} false-alarm allowance`,
    ...(nVar > 1 ? [split, `100% − ${share} = ${intervalLevel} target per variant`] : []),
    `Significant if p < ${cutoff}.`,
  ];
  CONCEPTS.confidence.context = steps;
  CONCEPTS.bonferroni.context = steps;
  CONCEPTS.bonferroni.tooltip = `False-alarm allowance: ${split}. Target per variant: ${intervalLevel}.`;
  const bfEl = document.getElementById('bonferroniAlert');
  if (nVar > 1) {
    bfEl.style.display = 'block';
    document.getElementById('bfCount').textContent = nVar;
    document.getElementById('bfTargetConf').textContent = targetLabel;
    document.getElementById('bfAlpha').textContent = intervalLevel;
  } else {
    bfEl.style.display = 'none';
  }

  variants.forEach(vr => {
    const n2 = v(vr.id+'-n'), c2 = v(vr.id+'-c');
    const p2 = n2 > 0 ? c2/n2 : 0;
    const rateEl = document.getElementById(vr.id+'-rate');
    if (rateEl) rateEl.textContent = n2 > 0 && c2 >= 0 ? fmtMetric(p2) : 'Undefined';

    const slot = document.getElementById('result-' + vr.id);
    if (!slot) return;

    if (n1 < 1 || n2 < 1 || c1 < 0 || c2 < 0 || ![n1, n2, c1, c2].every(Number.isInteger) ||
      ['ctrl-n', 'ctrl-c', vr.id+'-n', vr.id+'-c'].some(id => document.getElementById(id).value === '')) {
      slot.innerHTML = `<div class="result-card result-invalid" role="status"><span>Check inputs</span><button type="button" class="help-btn" aria-label="Input requirements" data-tooltip="${CONCEPTS.inputs.tooltip}" onclick="openConcept('inputs')">?</button></div>`;
      return;
    }

    const sdStatus = sharedSdStatus();
    const invalidGroup = !metricInputsValid(vr.id)
      ? hasGroupSds()
        ? 'Enter a visitor SD for both groups in this comparison.'
        : sdStatus === 'daily'
          ? 'Daily SD saved. Enter an SD per visitor to calculate A/B test results.'
          : sdStatus === 'missing'
            ? 'SD per visitor required. Enter it or calculate it from a visitor table.'
            : 'Enter a valid, non-negative SD per visitor.'
      : !isCountMode() && (c1 > n1 || c2 > n2)
        ? 'Conversions > Visitors: no unique-visitor count; please choose count mode.'
        : '';
    if (invalidGroup) {
      slot.innerHTML = `<div class="result-card result-invalid" role="alert"><span>${invalidGroup}</span></div>`;
      return;
    }

    const { z, pp, se, count, p: pVal, method, variance } = observedTest(n1, c1, n2, c2, tails, vr.id);
    if (!Number.isFinite(pVal) || !Number.isFinite(se)) {
      slot.innerHTML = `<div class="result-card result-invalid" role="alert"><span>Cannot estimate the test from these variance inputs.</span></div>`;
      return;
    }
    const exact = method === 'fisher';
    const uplift  = p1 > 0 ? (p2-p1)/p1 : NaN;
    const absDiff = p2 - p1;
    const interval = exact ? null : relativeInterval(n1, c1, n2, c2, adjAlpha, tails, vr.id);
    const significant = pVal < adjAlpha;
    const isWin  = significant && absDiff > 0;
    const isLoss = significant && absDiff < 0;
    const cardCls = isWin ? 'win' : isLoss ? 'loss' : '';

    let badgeCls, badgeTxt;
    if (isWin)       { badgeCls='badge-win';  badgeTxt='✓ Win'; }
    else if (isLoss) { badgeCls='badge-loss'; badgeTxt='✗ Loss'; }
    else             { badgeCls='badge-no';   badgeTxt='Not significant'; }

    const upCls = uplift > 0 ? 'pos' : uplift < 0 ? 'neg' : 'neu';
    const upSign = uplift > 0 ? '+' : '';

    slot.innerHTML = `
    <div class="result-card ${cardCls}">
      <div class="rc-head">
        <span class="rc-compact">Calculated confidence <strong>${calculatedConfidenceText(pVal)}</strong>
          <button type="button" class="help-btn" aria-label="About calculated confidence" data-tooltip="${CONCEPTS.calculatedConfidence.tooltip}" onclick="openConcept('calculatedConfidence')">?</button>
        </span>
        <span class="badge ${badgeCls}">${badgeTxt}</span>
      </div>

      <div class="rc-threshold">
        <span>${nVar > 1 ? 'Adjusted target' : 'Target confidence'} <strong>${intervalLevel}</strong></span>
        <span class="rc-pvalue">${pValueText(pVal)} ${pValueHelp()}${exact ? ' · Fisher exact' : method === 'welch' ? ' · Welch' : ''}</span>
      </div>
      <div class="effect-summary" id="effect-${vr.id}">
        <div class="effect-metric">
          <span class="effect-label">Uplift <button type="button" class="help-btn" aria-label="About relative uplift" data-tooltip="${CONCEPTS.uplift.tooltip}" onclick="openConcept('uplift')">?</button></span>
          <strong class="effect-value ${upCls}">${Number.isFinite(uplift) ? upSign + fmt(uplift*100,2) + '%' : 'undefined'}</strong>
        </div>
        <div class="effect-metric">
          <span class="effect-label">${exact ? '' : intervalLevel + ' '}Confidence interval <button type="button" class="help-btn" aria-label="About the confidence interval" data-concept="interval" onclick="openConcept('interval')">?</button></span>
          ${exact ? '<span class="effect-unavailable">Too few expected events or non-events for the score interval. The p-value uses Fisher’s exact test.</span>' : renderEffectInterval(interval)}
        </div>
      </div>

      <div class="calc-chain">
        <div class="cc-step cc-input">
          <span class="cc-key">${count ? 'Control mean μ₁ / visitor' : 'Control rate p₁'}</span>
          <span class="cc-val">${fmtMetric(p1)}</span>
        </div>
        <div class="cc-step cc-input">
          <span class="cc-key">${count ? `${vr.label} mean μ₂ / visitor` : `${vr.label} rate p₂`}</span>
          <span class="cc-val">${fmtMetric(p2)}</span>
        </div>

        <div class="cc-divider"></div>

        <div class="cc-step cc-mid" ${exact ? 'hidden' : ''}>
          <span class="cc-key">${count ? variance?.separate ? 'Visitor variances (control / variant)' : 'Shared variance per visitor' : 'Pooled p̄ = (c₁+c₂)/(n₁+n₂)'}</span>
          <span class="cc-val">${count ? variance?.separate ? `${fmt(variance.control, 4)} / ${fmt(variance.variant, 4)}` : fmt(groupVariance(), 4) : fmtPct(pp)}</span>
        </div>
        <div class="cc-step cc-mid" ${exact ? 'hidden' : ''}>
          <span class="cc-key">${count ? 'SE = √(s₁²/n₁ + s₂²/n₂)' : 'SE = √(p̄·(1−p̄)·(1/n₁+1/n₂))'}</span>
          <span class="cc-val">${fmt(se,6)}</span>
        </div>

        <div class="cc-divider"></div>

        <div class="cc-step cc-out" ${exact ? 'hidden' : ''}>
          <span class="cc-key cc-key--out">${count ? `${method === 'welch' ? 't' : 'Z'} = (μ₂−μ₁) / SE` : 'Z = (p₂−p₁) / SE'} <button class="help-btn" data-tooltip="${CONCEPTS.zscore.tooltip}" onclick="openConcept('zscore')">?</button></span>
          <span class="cc-val cc-val--out">${fmt(z,4)}</span>
        </div>
        <div class="cc-step cc-out" id="significance-${vr.id}">
          <span class="cc-key cc-key--out">p-value (${tails===2?'two':'one'}-tailed) <button class="help-btn" data-tooltip="${CONCEPTS.pvalue.tooltip}" onclick="openConcept('pvalue')">?</button></span>
          <span class="cc-val cc-val--out">${formatPValue(pVal)}</span>
        </div>

        <div class="cc-divider"></div>

        <div class="cc-step cc-result">
          <span class="cc-key cc-key--result">Target confidence <button class="help-btn" data-tooltip="${CONCEPTS.confidence.tooltip}" onclick="openConcept('confidence')">?</button></span>
          <span class="cc-val cc-val--result">${+(targetConf*100).toFixed(5)}%</span>
        </div>
        <div class="cc-step cc-result">
          <span class="cc-key cc-key--result">Significance level (alpha)${nVar > 1 ? ' (Bonferroni)' : ''} ${pValueHelp()}</span>
          <span class="cc-val cc-val--result">${cutoff}</span>
        </div>

        <div class="cc-divider"></div>

        <div class="cc-step cc-uplift">
          <span class="cc-key cc-key--result">Absolute diff.</span>
          <span class="cc-val cc-val--result ${upCls}">${upSign}${count ? `${fmt(absDiff,3)} / visitor` : `${fmt(absDiff*100,2)} pp`}</span>
        </div>
      </div>

    </div>`;
  });

  chartsDirty = true;
  renderCharts();
  renderDeepDive();
  if (!_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

// ─────────────────────────────────────────────────────────────────────────────
// CHARTS
// ─────────────────────────────────────────────────────────────────────────────

let cConf = null, cVis = null, cPowerVis = null, cPowerTime = null;

// Chance (in %) that a test with n1 / n2 visitors detects the assumed effect
function powerFromN(n1, n2, p1, p2, alpha, tails, variantId) {
  const count = isCountMode();
  if (p1 <= 0 || p2 < 0 || (!count && (p1 > 1 || p2 > 1)) || !(n1 > 0) || !(n2 > 0)) return null;
  const variance = count ? comparisonVariances(variantId) : null;
  const v1 = count ? variance.control : rateVariance(p1);
  const v2 = count ? variance.variant : rateVariance(p2);
  const se = Math.sqrt(v1 / n1 + v2 / n2);
  if (!(se > 0) || !Number.isFinite(se)) return null;
  const pooled = (p1*n1 + p2*n2)/(n1+n2);
  const cutoff = invNorm(1 - alpha / tails) * Math.sqrt(
    count ? se ** 2 : rateVariance(pooled)*(1/n1+1/n2));
  const difference = p2 - p1;
  return 100 * (1 - normalCDF((cutoff - difference)/se) + (tails === 2 ? normalCDF((-cutoff - difference)/se) : 0));
}

// Smallest (fractional) time unit where a growing metric f reaches target, or null within cap
function solveUnit(f, target, cap) {
  const ok = u => (f(u) ?? -Infinity) >= target;
  if (!ok(cap)) return null;
  let lo = 0, hi = cap;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return hi;
}

// At most ~400 x positions from 1 to end
function unitGrid(end) {
  const step = Math.max(1, Math.ceil(end / 400));
  const out = [];
  for (let u = 1; u < end; u += step) out.push(u);
  out.push(end);
  return out;
}

function projectedPValue(n1, c1, n2, c2, daily1, daily2, extraDays, uplift, tails, variantId) {
  if (!(n1 > 0) || !(n2 > 0) || c1 < 0 || c2 < 0 || extraDays < 0) return null;
  if (extraDays === 0) return observedTest(n1, c1, n2, c2, tails, variantId).p;
  const controlRate = c1 / n1;
  const variantRate = controlRate * (1 + uplift);
  if (variantRate < 0 || (!isCountMode() && variantRate > 1)) return null;
  const a = n1 + daily1 * extraDays, x = c1 + daily1 * extraDays * controlRate;
  const b = n2 + daily2 * extraDays, y = c2 + daily2 * extraDays * variantRate;
  if (!isCountMode() && sparseBinary(a, x, b, y)) return null;
  const result = zTest(a, x, b, y, variantId);
  return Number.isFinite(result.z) ? pFromZ(result.z, tails) : null;
}

function readPlanningSplit(raw, observed) {
  const values = raw ? raw.split('/').map(value => Number(value.trim().replace(',', '.'))) : observed;
  if (values.length !== observed.length || values.some(value => !Number.isFinite(value) || value <= 0)) return null;
  const sum = values.reduce((total, value) => total + value, 0);
  return Number.isFinite(sum) ? values.map(value => value / sum) : null;
}

function onPlanningInput() {
  chartsDirty = true;
  renderCharts();
  if (!_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

const PROJECTION_COLORS = { observed: '#4f78d6', planned: '#7c3aed', equal: '#68788e', now: '#b9862f', target: '#197b59' };

const projectionGuides = {
  id: 'projection-guides',
  beforeDatasetsDraw(chart) {
    const { ctx, chartArea, scales } = chart;
    if (!chartArea?.width || !chartArea.height) return;
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    chart.data.datasets.forEach((dataset, index) => {
      if (!dataset.dayGuide || !chart.isDatasetVisible(index)) return;
      const { x, y } = dataset.data[0];
      const dayX = scales.x.getPixelForValue(x);
      const anchorY = dataset.dayGuide === 'point' ? scales.y.getPixelForValue(y) : chartArea.top;
      ctx.strokeStyle = dataset.borderColor;
      ctx.beginPath();
      ctx.moveTo(dayX, anchorY);
      ctx.lineTo(dayX, chartArea.bottom);
      ctx.stroke();
    });
    ctx.restore();
  },
  afterDatasetsDraw(chart) {
    const threshold = chart.data.datasets.find(dataset => dataset.alphaLine);
    const { ctx, chartArea, scales } = chart;
    if (!threshold || !chartArea?.width || !chartArea.height) return;
    const y = scales.y.getPixelForValue(threshold.data[0].y);
    const height = 18;
    const top = Math.max(chartArea.top, Math.min(y - height - 3, chartArea.bottom - height));
    ctx.save();
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    const width = Math.ceil(ctx.measureText(threshold.label).width) + 10;
    const left = chartArea.right - width - 5;
    ctx.fillStyle = threshold.borderColor;
    ctx.fillRect(left, top, width, height);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(threshold.label, left + 5, top + height / 2);
    ctx.restore();
  },
};

function projectionDayAxis(end) {
  return {
    type: 'linear', min: 1, max: end,
    title: { display: true, text: 'Day since test start', font: { size: 11 } },
    ticks: { maxTicksLimit: 12, precision: 0, font: { size: 11 }, callback: value => value.toLocaleString() },
  };
}

function projectionMarker(label, day, value, color, current = false) {
  return {
    label, data: [{ x: day, y: value }], borderColor: color, backgroundColor: color,
    dayGuide: current ? 'full' : 'point', pointStyle: current ? 'rectRot' : 'circle',
    pointRadius: 5, pointHitRadius: 8, showLine: false, order: 0,
  };
}

function createPValueChart(chartId, end, datasets) {
  const logarithmic = pChartIsLogarithmic(chartId);
  return new Chart(document.getElementById(chartId), {
    type: 'line',
    data: { datasets: pValueDatasets(datasets, logarithmic) },
    plugins: [projectionGuides],
    options: {
      responsive: true, maintainAspectRatio: false, parsing: false,
      plugins: {
        legend: {
          position: 'top',
          labels: {
            usePointStyle: true, boxWidth: 13, padding: 10, font: { size: 11 },
            filter: (item, data) => !data.datasets[item.datasetIndex].alphaLine,
          },
        },
        tooltip: {
          callbacks: {
            title: items => items.length ? `Day ${items[0].raw.x.toLocaleString()}` : '',
            label: ({ dataset, raw }) => raw.p === null ? null : `${dataset.label}: ${pValueText(raw.p)}`,
          },
        },
      },
      scales: { x: projectionDayAxis(end), y: pValueAxis(logarithmic) },
    },
  });
}

function renderCharts() {
  updateRail();
  if (!chartsDirty) return;
  chartsDirty = false;

  const since         = Math.max(1, parseInt(document.getElementById('scSince').value) || 1);
  const upliftRaw     = parseFloat(document.getElementById('scUplift').value);
  const expectedUplift = upliftRaw / 100;
  const power         = parseFloat(document.querySelector('input[name="sPower"]:checked')?.value || '0.80');
  const tails         = parseInt(document.querySelector('input[name="sType"]:checked')?.value || '2');
  const familyConf    = parseFloat(document.querySelector('input[name="sConf"]:checked')?.value || '0.95');
  const alpha         = (1 - familyConf) / Math.max(1, variants.length);
  const count = isCountMode();

  const readCount = id => {
    const raw = document.getElementById(id).value;
    const value = Number(raw);
    return raw !== '' && Number.isSafeInteger(value) && value >= 0 ? value : NaN;
  };
  const ids = allGroupIds();
  const visitors = ids.map(id => readCount(id + '-n'));
  const [ctrlN] = visitors;
  const ctrlC = readCount('ctrl-c');
  const controlRate = ctrlN > 0 && (count || ctrlC <= ctrlN) ? ctrlC / ctrlN : NaN;

  const baselineField = document.getElementById('scBaseline');
  document.getElementById('scBaselineLabel').textContent = count ? 'Planning baseline mean per visitor' : 'Planning baseline rate (%)';
  baselineField.max = count ? '' : '100';
  baselineField.placeholder = count ? 'Observed control mean' : 'Observed control rate';
  const p1 = baselineField.value === '' ? controlRate : Number(baselineField.value) / (count ? 1 : 100);
  const p2 = p1 * (1 + expectedUplift);
  const rawSplit = document.getElementById('scSplit').value.trim();
  const split = readPlanningSplit(rawSplit, visitors);
  const trafficField = document.getElementById('scTraffic');
  const rawTraffic = trafficField.value;
  const traffic = rawTraffic === '' ? visitors.reduce((total, value) => total + value, 0) / since : Number(rawTraffic);
  const usableTraffic = Number.isFinite(traffic) && traffic > 0;
  const baselineValid = Number.isFinite(p1) && p1 > 0 && Number.isFinite(p2) && p2 >= 0 &&
    (count || (p1 <= 1 && p2 <= 1));
  const hasEffect = baselineValid && (tails === 1 ? expectedUplift > 0 : expectedUplift !== 0);

  const worstPower = sizes => {
    if (!baselineValid || !variants.length || !sizes) return null;
    const powers = variants.map((vr, i) => powerFromN(sizes[0], sizes[i + 1], p1, p2, alpha, tails, vr.id));
    return powers.some(value => value === null || !Number.isFinite(value)) ? null : Math.min(...powers);
  };
  const plannedPower = n => worstPower(split?.map(share => share * n));
  const sampleFor = goal => {
    const required = hasEffect && split ? solveUnit(plannedPower, goal * 100, 1e10) : null;
    return required === null ? null : split.map(share => Math.ceil(required * share));
  };
  const required = sampleFor(power);
  const requiredTotal = required ? sum(required) : null;
  const reqUnit = requiredTotal && usableTraffic ? Math.ceil(requiredTotal / traffic) : null;
  const currentPower = worstPower(visitors);
  document.getElementById('currentPower').textContent = currentPower === null ? 'Power unavailable for the current visitor counts.'
    : `Power at current group sizes: ${fmt(currentPower, 1)}% for the assumed ${fmt(upliftRaw, 1)}% relative effect.`;

  let planMessage = '';
  if (!split) planMessage = 'Enter one positive split weight per group, separated by slashes.';
  else if (!baselineValid) planMessage = 'Enter a positive baseline and a feasible planned effect.';
  else if (!hasEffect) planMessage = tails === 1 ? 'An increase-only plan needs a positive effect.' : 'Enter a non-zero planned effect.';
  else if (!metricInputsValid()) planMessage = 'Enter visitor SDs to plan a count metric.';
  else if (!required) planMessage = 'Sample size unavailable for these assumptions.';
  else {
    const sizes = required.map((n, i) => `${i === 0 ? 'Control' : variants[i - 1].label} ${n.toLocaleString()}`).join(', ');
    planMessage = `${requiredTotal.toLocaleString()} planned visitors (${sizes}).`;
    if (!usableTraffic) planMessage += ' Enter expected new visitors per day to estimate duration.';
    else planMessage += ` About ${reqUnit.toLocaleString()} days at ${traffic.toLocaleString()} new visitors per day.`;
    if (!count && required.slice(1).some(n => sparseBinary(required[0], required[0] * p1, n, n * p2))) {
      planMessage += ' Expected counts are sparse. Power uses a normal approximation.';
    }
  }
  document.getElementById('planningStatus').textContent = planMessage;

  let forecast = null;
  variants.forEach((vr, i) => {
    const n = visitors[i + 1], c = readCount(vr.id + '-c');
    if (!Number.isFinite(ctrlC) || !Number.isFinite(c) || ctrlN <= 0 || n <= 0 || !Number.isFinite(n)) return;
    const result = observedTest(ctrlN, ctrlC, n, c, tails, vr.id);
    if (Number.isFinite(result.p) && (!forecast || result.p > forecast.p)) forecast = { vr, i, n, c, p: result.p };
  });
  const observedUplift = forecast && controlRate > 0 ? (forecast.c / forecast.n) / controlRate - 1 : 0;
  const futureTraffic = (index, current) => rawTraffic || rawSplit
    ? (usableTraffic && split ? split[index] * traffic : 0) : current / since;
  const f1 = futureTraffic(0, ctrlN);
  const f2 = forecast ? futureTraffic(forecast.i + 1, forecast.n) : 0;
  const basisTxt = usableTraffic
    ? `${rawTraffic ? 'Planned' : 'Full-period average'} · ${Math.round(traffic).toLocaleString()} visitors / day`
    : 'Enter expected new visitors per day';
  const evidenceAt = (u, uplift = observedUplift) => {
    if (!forecast || u < since) return null;
    if (u === since) return forecast.p;
    if (!(controlRate > 0) || !(f1 > 0) || !(f2 > 0)) return null;
    return projectedPValue(ctrlN, ctrlC, forecast.n, forecast.c, f1, f2, u - since, uplift, tails, forecast.vr.id);
  };
  const CAP = 100000;
  const crossingFor = (uplift = observedUplift) => {
    if (evidenceAt(since) === null) return null;
    if (evidenceAt(since) < alpha) return since;
    if (uplift === 0 || (tails === 1 && uplift < 0)) return null;
    const extra = solveUnit(days => {
      const p = evidenceAt(since + days, uplift);
      return p === null || p >= alpha ? null : 1;
    }, 1, CAP);
    return extra === null ? null : since + extra;
  };
  const crossExact = crossingFor();
  const crossUnit = crossExact ? Math.max(1, Math.ceil(crossExact)) : null;

  const horizon = Math.max(since * 4, 100);
  const futureCrossing = crossUnit > since && crossUnit <= horizon;
  const units = [...new Set([since, ...unitGrid(horizon).filter(day => day > since), ...(futureCrossing ? [crossUnit] : [])])]
    .sort((a, b) => a - b);
  const alphaText = alpha.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
  const direction = observedUplift < 0 ? 'decrease' : 'increase';
  const crossingText = crossing => crossing === null || crossing > horizon ? `Not within ${horizon - since} more days`
    : crossing <= since ? `Significant ${direction}` : `Day ${Math.ceil(crossing)} (+${Math.ceil(crossing) - since} days)`;

  // Stat summary row
  const statEl = document.getElementById('scenStatRow');
  const sampleDisplay = requiredTotal === null ? 'Unavailable'
    : `${requiredTotal.toLocaleString()} visitors${reqUnit ? ` · about ${reqUnit.toLocaleString()} days` : ''}`;
  statEl.innerHTML = `
    <div class="scen-stat">
      <span class="scen-stat-label">Traffic basis</span>
      <span class="scen-stat-val">${basisTxt}</span>
    </div>
    <div class="scen-stat">
      <span class="scen-stat-label">${forecast ? `${forecast.vr.label} · now on day ${since}` : 'Observed result'} ${pValueHelp()}</span>
      <span class="scen-stat-val">${forecast ? `${pValueText(forecast.p)} · α = ${alphaText}` : 'Enter full-period counts'}</span>
    </div>
    <div class="scen-stat">
      <span class="scen-stat-label">Planned ${fmt(power * 100, 0)}% power</span>
      <span class="scen-stat-val">${sampleDisplay}</span>
    </div>
    <div class="scen-stat">
      <span class="scen-stat-label">Projected significance at the observed effect</span>
      <span class="scen-stat-val" title="Conditional extrapolation for the comparison with the largest current p-value. Use a prespecified stopping rule.">${forecast ? crossingText(crossExact) : 'Unavailable'}</span>
    </div>`;

  // Every scenario starts with the observed p-value and changes only future rates.
  const effectText = uplift => `${uplift > 0 ? '+' : ''}${fmt(uplift * 100, 1)}%`;
  const scenarioEffects = [
    { label: `Observed effect continues (${effectText(observedUplift)})`, uplift: observedUplift, color: PROJECTION_COLORS.observed, dash: [] },
    { label: 'Equal rates from now (0%)', uplift: 0, color: PROJECTION_COLORS.equal, dash: [2, 4] },
    {
      label: Number.isFinite(expectedUplift) ? `Planned effect from now (${effectText(expectedUplift)})` : 'Planned effect unavailable',
      uplift: expectedUplift, color: PROJECTION_COLORS.planned, dash: [8, 4],
    },
  ];
  const scenarioDatasets = scenarioEffects.map(({ label, uplift, color, dash }, index) => ({
    label, data: units.map(day => ({ x: day, y: evidenceAt(day, uplift) })),
    borderColor: color, backgroundColor: color, pointStyle: 'line',
    tension: 0, pointRadius: 0, pointHitRadius: 6, borderWidth: index === 0 ? 2.5 : 2,
    borderDash: dash, fill: false, order: 10 - index,
  }));
  const threshold = {
    label: `α = ${alphaText}`, alphaLine: true,
    data: [{ x: 1, y: alpha }, { x: horizon, y: alpha }],
    borderColor: PROJECTION_COLORS.target, borderWidth: 2, borderDash: [8, 4],
    pointRadius: 0, fill: false, order: 5,
  };
  const nowText = `Now · day ${since.toLocaleString()}`;
  const measuredNow = projectionMarker(nowText, since, evidenceAt(since), PROJECTION_COLORS.now, true);
  const crossing = futureCrossing
    ? [projectionMarker(`Projected significance · day ${crossUnit.toLocaleString()}`, crossUnit, evidenceAt(crossUnit), PROJECTION_COLORS.target)] : [];

  if (cConf) cConf.destroy();
  cConf = createPValueChart('cConf', horizon, [scenarioDatasets[0], threshold, measuredNow, ...crossing]);
  if (cVis) cVis.destroy();
  cVis = createPValueChart('cVis', horizon, [threshold, ...scenarioDatasets, measuredNow]);

  // ── Power planning charts ──────────────────────────────────────────────
  const powerLevels = [0.70, 0.75, 0.80, 0.85, 0.90, 0.95];
  const powerLabels = powerLevels.map(p => `${fmt(p*100,0)}%`);

  // Sample size is determined by the planned design independently of traffic.
  const visitorsByPower = powerLevels.map(goal => {
    const sizes = sampleFor(goal);
    return sizes ? sum(sizes) : null;
  });

  if (cPowerVis) cPowerVis.destroy();
  cPowerVis = new Chart(document.getElementById('cPowerVis'), {
    type: 'bar',
    data: {
      labels: powerLabels,
      datasets: [{
        label: 'Visitors needed',
        data: visitorsByPower,
        borderColor: '#4f78d6',
        backgroundColor: 'rgba(79,120,214,0.2)',
        borderWidth: 2,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: c => c.raw !== null
              ? `${c.raw.toLocaleString()} visitors${usableTraffic ? ` · about ${Math.ceil(c.raw / traffic).toLocaleString()} days` : ''}`
              : null
          }
        }
      },
      scales: {
        y: {
          title: { display: true, text: 'Visitors (overall)', font: { size: 11 } },
          ticks: { font: { size: 10 }, callback: v => Math.round(v).toLocaleString() }
        },
        x: {
          title: { display: true, text: 'Power level', font: { size: 11 } },
          ticks: { font: { size: 10 } }
        }
      }
    }
  });

  const reach95 = usableTraffic && visitorsByPower.at(-1) ? visitorsByPower.at(-1) / traffic : 0;
  const endP = Math.max(10, Math.ceil(Math.max(since, reach95, reqUnit ?? 0) * 1.2));
  const powerDays = [...new Set([...unitGrid(endP), since, ...(reqUnit ? [reqUnit] : [])])].sort((a, b) => a - b);
  const powerCurve = requiredTotal && usableTraffic ? powerDays.map(day => ({ x: day, y: plannedPower(day * traffic) })) : [];
  const targetPowerText = `${fmt(power * 100, 0)}% power target`;
  const targetMarkers = reqUnit ? [{
    ...projectionMarker(`${targetPowerText} · day ${reqUnit.toLocaleString()}`, reqUnit, power * 100, PROJECTION_COLORS.target),
    powerTarget: true,
  }] : [];

  if (cPowerTime) cPowerTime.destroy();
  cPowerTime = new Chart(document.getElementById('cPowerTime'), {
    type: 'line',
    plugins: [projectionGuides],
    data: {
      datasets: [{
        label: 'Planned power',
        data: powerCurve,
        borderColor: PROJECTION_COLORS.planned,
        backgroundColor: 'rgba(124,58,237,0.1)',
        fill: 'origin',
        tension: 0,
        pointRadius: 0,
        pointHitRadius: 8,
        pointStyle: 'line',
        borderWidth: 2,
        order: 10,
      }, {
        label: targetPowerText,
        powerTarget: true,
        data: powerDays.map(day => ({ x: day, y: power * 100 })),
        borderColor: PROJECTION_COLORS.target, pointStyle: 'line',
        borderWidth: 1.5, borderDash: [6, 4],
        pointRadius: 0, pointHitRadius: 6, pointHoverRadius: 0, fill: false, order: 20,
      }, {
        ...projectionMarker(nowText, since, currentPower, PROJECTION_COLORS.now, true),
        currentPower: true,
      }, ...targetMarkers]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      parsing: false,
      layout: { padding: { top: 8, right: 8 } },
      plugins: {
        legend: {
          position: 'top',
          labels: { usePointStyle: true, boxWidth: 13, padding: 10, font: { size: 11 },
            filter: (item, data) => data.datasets[item.datasetIndex].dayGuide !== 'point' }
        },
        tooltip: {
          filter: (item, _index, items) => {
            if (!item.dataset.powerTarget || item.dataset.dayGuide === 'point') return true;
            return !items.some(candidate => candidate.dataset.powerTarget && candidate.dataset.dayGuide === 'point');
          },
          callbacks: {
            title: items => {
              const item = items[0];
              if (!item) return '';
              const day = item.dataset.powerTarget && reqUnit ? reqUnit : item.raw.x;
              return `Day ${day.toLocaleString()}`;
            },
            label: ({ dataset, raw }) => {
              if (dataset.powerTarget) {
                return reqUnit ? `${targetPowerText} · ${requiredTotal.toLocaleString()} planned visitors` : targetPowerText;
              }
              return `${dataset.currentPower ? 'Power at current group sizes' : 'Planned power'}: ${fmt(raw.y, 1)}%`;
            },
          },
        },
      },
      scales: {
        x: projectionDayAxis(endP),
        y: {
          min: 0, max: 100,
          title: { display: true, text: 'Power (%)', font: { size: 11 } },
          ticks: { font: { size: 11 }, stepSize: 20, callback: value => `${value}%` },
        }
      }
    }
  });
}

// Apply IDH chart defaults
Chart.defaults.font.family = "'IBM Plex Mono', monospace";
Chart.defaults.font.size = 10;
Chart.defaults.color = '#6f7689';
Chart.defaults.borderColor = '#d7dbe6';

document.getElementById('scSince').addEventListener('input', () => {
  syncDateFromSince();
  onPlanningInput();
});

// ── Start date → "running since" in days ────────────────────────────────────

const SINCE_HINT_DEFAULT = document.getElementById('scSinceHint').textContent;
const PLANNING_INPUTS = { planBase: 'scBaseline', planSplit: 'scSplit', planTraffic: 'scTraffic' };

function localDateStr(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseLocalDate(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str || '');
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return isNaN(d) ? null : d;
}

// Whole calendar days from start to today, at least 1 (a test started today counts as day 1)
function daysSince(str) {
  const start = parseLocalDate(str);
  if (!start) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(1, Math.round((today - start) / 86400000));
}

function setSinceHint(days, dateStr) {
  const label = parseLocalDate(dateStr).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  document.getElementById('scSinceHint').textContent = `${days} ${days === 1 ? 'day' : 'days'} since ${label} - time units are days`;
}

function applySinceDate() {
  const dateEl = document.getElementById('scSinceDate');
  const days = daysSince(dateEl.value);
  if (days === null) { document.getElementById('scSinceHint').textContent = SINCE_HINT_DEFAULT; return false; }
  const el = document.getElementById('scSince');
  el.value = days;
  el.dataset.manual = '1';
  setSinceHint(days, dateEl.value);
  return true;
}

// Number → date: start date = today minus the typed number of days
function syncDateFromSince() {
  const days = parseInt(document.getElementById('scSince').value);
  if (!(days >= 1)) { clearSinceDate(); return; }
  const now = new Date();
  const start = localDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days));
  document.getElementById('scSinceDate').value = start;
  setSinceHint(days, start);
}

function clearSinceDate() {
  document.getElementById('scSinceDate').value = '';
  document.getElementById('scSinceHint').textContent = SINCE_HINT_DEFAULT;
}

function onSinceDateChange() {
  applySinceDate();
  chartsDirty = true;
  renderCharts();
  if (!_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

document.getElementById('scSinceDate').max = localDateStr(new Date());

// ─────────────────────────────────────────────────────────────────────────────
// SHARE / RESTORE STATE
// ─────────────────────────────────────────────────────────────────────────────

function buildStateParams() {
  const p = new URLSearchParams();
  const name = document.getElementById('testName').value.trim();
  if (name) p.set('name', name);
  p.set('metric', isCountMode() ? 'count' : 'binary');
  const sd = document.getElementById('sdPerVisitor');
  if (sd.value !== '') p.set(sd.dataset.source === 'daily' ? 'dailySd' : 'sd', sd.value);
  if (sd.value !== '' && sd.dataset.sampleSize) p.set('sdSampleN', sd.dataset.sampleSize);
  allGroupIds().forEach((id, i) => {
    const field = document.getElementById(`${id}-sd`);
    if (field.value === '') return;
    p.set(`armSd${i}`, field.value);
    if (field.dataset.sampleSize) p.set(`armSdN${i}`, field.dataset.sampleSize);
  });
  document.querySelectorAll('.p-chart-scale').forEach(toggle => {
    p.set(toggle.name, toggle.checked ? 'logarithmic' : 'linear');
  });
  p.set('vis',   document.getElementById('sTotalVis').value);
  p.set('conf',  document.querySelector('input[name="sConf"]:checked')?.value || '0.95');
  p.set('pwr',   document.querySelector('input[name="sPower"]:checked')?.value || '0.80');
  p.set('type',  document.querySelector('input[name="sType"]:checked')?.value || '2');
  p.set('cd',    parseInt(document.getElementById('ctrl-dist-val').textContent));
  p.set('cn',    document.getElementById('ctrl-n').value);
  p.set('cc',    document.getElementById('ctrl-c').value);
  p.set('since', document.getElementById('scSince').value);
  p.set('start', document.getElementById('scSinceDate').value);
  p.set('scupl', document.getElementById('scUplift').value);
  Object.entries(PLANNING_INPUTS).forEach(([key, id]) => {
    const value = document.getElementById(id).value;
    if (value !== '') p.set(key, value);
  });
  p.set('theme', document.documentElement.getAttribute('data-theme') || 'light');
  p.set('calc',  document.getElementById('calcToggle')?.dataset.state || 'off');
  p.set('proj',  document.getElementById('projToggle')?.checked ? '1' : '0');
  p.set('sb',    document.querySelector('.dashboard')?.classList.contains('sidebar-collapsed') ? '1' : '0');
  p.set('dd',    deepEnabled() ? '1' : '0');
  p.set('rw',    deepWindowRaw());
  p.set('nv',    variants.length);
  variants.forEach((vr, i) => {
    if (vr.id !== `v${i}`) p.set(`vi${i}`, vr.id.slice(1));
    p.set(`vd${i}`, parseInt(document.getElementById(vr.id + '-dist-val').textContent));
    p.set(`vn${i}`, document.getElementById(vr.id + '-n').value);
    p.set(`vc${i}`, document.getElementById(vr.id + '-c').value);
  });
  // Daily data last: it's by far the longest part of the link
  const dz = deepData ? deepEncoded : deepPending;
  if (dz) p.set('dz', dz);
  return p;
}

function stateUrl(params = buildStateParams()) {
  return location.origin + location.pathname + '?' + params.toString();
}

async function duplicateTest() {
  const params = buildStateParams();
  if (!deepData || params.has('dz') || typeof CompressionStream === 'undefined') {
    window.open(stateUrl(params), '_blank', 'noopener');
    return;
  }

  // Open the tab during the click, even if a recent import is still being compressed.
  const copy = window.open('about:blank', '_blank');
  if (!copy) return;
  copy.opener = null;
  const dailyData = await encodeDeepData(deepData).catch(() => '');
  if (dailyData) params.set('dz', dailyData);
  if (!copy.closed) copy.location.replace(stateUrl(params));
}

function shareState() {
  const url = stateUrl();
  navigator.clipboard.writeText(url).then(() => {
    const t = document.getElementById('shareToast');
    t.textContent = url.length > URL_WARN_CHARS
      ? `Link copied - ${fmt(url.length / 1024, 1)} KB, some apps cut links this long`
      : 'Link copied!';
    t.classList.add('share-toast--visible');
    setTimeout(() => t.classList.remove('share-toast--visible'), url.length > URL_WARN_CHARS ? 4500 : 2200);
  });
}

let _restoring = false;

function restoreFromParams() {
  const p = new URLSearchParams(location.search);
  document.getElementById('testName').value = p.get('name') || '';
  document.querySelectorAll('.p-chart-scale').forEach(toggle => {
    toggle.checked = (p.get(toggle.name) ?? p.get('scale')) === 'logarithmic';
  });
  _restoring = true;
  document.querySelector(`input[name="sMetric"][value="${p.get('metric') === 'count' ? 'count' : 'binary'}"]`).checked = true;
  const sampleSize = key => {
    const size = Number(p.get(key));
    return Number.isSafeInteger(size) && size >= 2 ? size : undefined;
  };
  if (p.has('dailySd')) setSdValue(p.get('dailySd'), 'daily');
  else if (p.has('sd')) setSdValue(p.get('sd'), 'visitor', undefined, sampleSize('sdSampleN'));
  legacyDispIgnored = p.has('disp');
  updateTestName();
  _restoring = false;
  updateMetricModeUI();
  if (!p.has('vis')) return false;

  _restoring = true;

  document.getElementById('sTotalVis').value = p.get('vis');

  const conf = p.get('conf');
  if (conf) document.querySelector(`input[name="sConf"][value="${conf}"]`)?.click();
  const pwr = p.get('pwr');
  if (pwr) document.querySelector(`input[name="sPower"][value="${pwr}"]`)?.click();
  const type = p.get('type');
  if (type) document.querySelector(`input[name="sType"][value="${type}"]`)?.click();

  if (p.has('calc')) {
    // Legacy binary links: 0 = summary, 1 = full
    const raw = p.get('calc');
    setCalcMode(raw === '0' ? 'on' : raw === '1' ? 'full' : raw, true);
  }
  if (p.get('sb') === '1') toggleSidebar(true, true);
  if (p.has('proj')) {
    const showProj = p.get('proj') !== '0';
    const toggle = document.getElementById('projToggle');
    if (toggle) { toggle.checked = showProj; toggleProjection(showProj, true); }
  }
  const rw = document.querySelector(`input[name="sWindow"][value="${p.get('rw')}"]`);
  if (rw) rw.checked = true;
  if (p.get('dd') === '1') {
    document.getElementById('deepToggle').checked = true;
    toggleDeepDive(true, true);
  }

  if (p.has('since')) { const el = document.getElementById('scSince'); el.value = p.get('since'); el.dataset.manual = '1'; }
  // A shared start date wins over the stored day count, so old links stay up to date
  const start = p.get('start');
  if (start) document.getElementById('scSinceDate').value = start;
  if (start !== '' && !applySinceDate()) syncDateFromSince();
  if (p.has('scupl')) document.getElementById('scUplift').value = p.get('scupl');
  Object.entries(PLANNING_INPUTS).forEach(([key, id]) => {
    if (p.has(key)) document.getElementById(id).value = p.get(key);
  });

  const nv = Math.min(parseInt(p.get('nv')) || 0, COLORS.length);
  for (let i = 0; i < nv; i++) {
    const index = Number(p.get(`vi${i}`) ?? i);
    if (Number.isSafeInteger(index) && index >= nextIdx && index <= 1_000_000) nextIdx = index;
    addVariant();
  }

  // Apply values only after all variants exist: addVariant() rebalances every group to an even split
  variants.forEach((vr, i) => {
    setKnobDisplay(vr.id, parseInt(p.get(`vd${i}`)));
    document.getElementById(vr.id + '-n').value = p.get(`vn${i}`) ?? 5000;
    document.getElementById(vr.id + '-c').value = p.get(`vc${i}`) ?? 0;
  });
  setKnobDisplay('ctrl', parseInt(p.get('cd')));
  document.getElementById('ctrl-n').value = p.get('cn') ?? 5000;
  document.getElementById('ctrl-c').value = p.get('cc') ?? 250;
  allGroupIds().forEach((id, i) => {
    if (p.has(`armSd${i}`)) setSdValue(p.get(`armSd${i}`), 'visitor', id, sampleSize(`armSdN${i}`));
  });
  document.getElementById('sTotalVis').value = p.get('vis');
  updateMetricModeUI();

  // Daily data is compressed, so it arrives a moment later; keep it in the URL meanwhile
  const dz = p.get('dz');
  if (dz) deepPending = dz;

  _restoring = false;
  recalc();

  if (dz) {
    decodeDeepData(dz)
      .then(data => {
        if (deepPending !== dz) return;
        setDeepData(data, dz);
        chartsDirty = true;
        renderCharts();
        renderDeepDive();
        history.replaceState(null, '', '?' + buildStateParams().toString());
      })
      .catch(() => {
        if (deepPending !== dz) return;
        deepPending = '';
        document.getElementById('deepInfo').textContent = 'The daily data in this link could not be read.';
      });
  }
  return true;
}

function copyChart(chartId) {
  const canvas = document.getElementById(chartId);
  const btn = event?.target?.closest('.chart-copy-btn');
  if (!canvas) return;

  canvas.toBlob(blob => {
    if (!blob) {
      alert('Failed to capture chart');
      return;
    }

    navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      .then(() => {
        if (btn) {
          const origContent = btn.innerHTML;
          btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';
          setTimeout(() => btn.innerHTML = origContent, 1500);
        }
      })
      .catch(err => {
        console.error('Copy failed:', err);
        alert('Failed to copy chart. Your browser may not support this feature.');
      });
  }, 'image/png');
}

function toggleProjection(show, skipHistory) {
  const hidden = !show;
  document.getElementById('projectionMetrics').classList.toggle('proj-hidden', !show && !deepEnabled());
  document.getElementById('powerChartsRow')?.classList.toggle('proj-hidden', hidden);
  document.getElementById('powerRadioGroup')?.classList.toggle('proj-hidden', hidden);
  document.getElementById('projectionSidebarLabel')?.classList.toggle('proj-hidden', hidden);
  document.getElementById('projectionSidebar')?.classList.toggle('proj-hidden', hidden);
  updateRail();
  if (!skipHistory && !_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

// Result detail level: off = one-line result, on = summary, full = summary + calculation steps
const CALC_MODES = ['off', 'on', 'full'];
const CALC_MODE_LABELS = { off: 'Off', on: 'On', full: 'Full' };

function setCalcMode(mode, skipHistory) {
  if (!CALC_MODES.includes(mode)) mode = 'off';
  const group = document.getElementById('calcToggle');
  group.dataset.state = mode;
  const radio = group.querySelector(`input[value="${mode}"]`);
  if (radio) radio.checked = true;
  document.getElementById('calcToggleState').textContent = CALC_MODE_LABELS[mode];
  const grid = document.getElementById('groupsGrid');
  grid.classList.toggle('calc-hidden', mode !== 'full');
  grid.classList.toggle('calc-collapsed', mode === 'off');
  if (!skipHistory && !_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

function toggleSidebar(collapse, skipHistory) {
  const dash = document.querySelector('.dashboard');
  const c = typeof collapse === 'boolean' ? collapse : !dash.classList.contains('sidebar-collapsed');
  dash.classList.toggle('sidebar-collapsed', c);
  const btn = document.getElementById('sidebarCollapseBtn');
  const txt = c ? 'Expand sidebar' : 'Collapse sidebar';
  btn.setAttribute('aria-label', txt);
  btn.title = txt;
  updateRail();
  positionCollapseHandle();
  if (!skipHistory && !_restoring) history.replaceState(null, '', '?' + buildStateParams().toString());
}

// Keep the collapse handle at the vertical middle of the visible part of the (sticky) sidebar
function positionCollapseHandle() {
  const btn = document.getElementById('sidebarCollapseBtn');
  const sb = document.getElementById('groupsSidebar');
  if (!btn || !sb) return;
  const r = sb.getBoundingClientRect();
  const top = Math.max(r.top, 0), bottom = Math.min(r.bottom, window.innerHeight);
  btn.style.top = `${(top + bottom) / 2}px`;
}
window.addEventListener('scroll', positionCollapseHandle, { passive: true });
window.addEventListener('resize', positionCollapseHandle);

function syncStickyHeaderOffset() {
  const header = document.querySelector('header');
  document.documentElement.style.setProperty('--sticky-header-h', `${header.offsetHeight}px`);
}

new ResizeObserver(syncStickyHeaderOffset).observe(document.querySelector('header'));

function updateRail() {
  const visEl = document.getElementById('railVis');
  if (!visEl) return;
  const vis = parseInt(document.getElementById('sTotalVis').value) || 0;
  visEl.textContent = vis.toLocaleString();

  const conf  = parseFloat(document.querySelector('input[name="sConf"]:checked')?.value || '0.95');
  const tails = document.querySelector('input[name="sType"]:checked')?.value || '2';
  const power = parseFloat(document.querySelector('input[name="sPower"]:checked')?.value || '0.80');
  const pct = x => `${+(x * 100).toFixed(3)}%`;
  const chips = [
    ['Conf', pct(conf)],
    ['Test', tails === '2' ? '2-tail' : '1-tail'],
  ];
  if (document.getElementById('projToggle')?.checked) {
    const since = document.getElementById('scSince').value;
    const upl = parseFloat(document.getElementById('scUplift').value);
    chips.push(
      ['Power', pct(power)],
      ['Since', since || '-'],
      ['Uplift', isFinite(upl) ? `${upl > 0 ? '+' : ''}${upl}%` : '-'],
    );
  }
  if (deepEnabled()) chips.push(['Basis', !deepData ? 'avg' : deepWindowRaw() === 'all' ? 'all' : `${deepWindowRaw()}d`]);
  document.getElementById('railChips').innerHTML = chips
    .map(([k, val]) => `<span class="rail-chip"><span class="rail-chip-k">${k}</span><span class="rail-chip-v">${val}</span></span>`)
    .join('');
}

// Boot: restore from URL or render defaults
setCalcMode(document.getElementById('calcToggle').dataset.state, true);
toggleProjection(document.getElementById('projToggle').checked, true);
if (!restoreFromParams()) {
  addVariant();
  document.getElementById('v0-c').value = 280;
  syncDateFromSince();
  recalc();
}
positionCollapseHandle();
syncStickyHeaderOffset();
