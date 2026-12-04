function relativeInterval(n1, c1, n2, c2, alpha = 0.05, tails = 2, variantId) {
  if (![n1, c1, n2, c2].every(Number.isFinite) || n1 <= 0 || n2 <= 0 ||
      c1 < 0 || c2 < 0 || ![n1, c1, n2, c2].every(Number.isInteger) ||
      !(alpha > 0 && alpha < 1)) return null;
  if (isCountMode() && !metricInputsValid(variantId)) return null;
  const baseline = c1 / n1, variant = c2 / n2;
  if (baseline === 0) return { uplift: null, lower: null, upper: null };
  if (isCountMode()) {
    const { control, variant: variantVariance } = comparisonVariances(variantId);
    if (![control, variantVariance].every(Number.isFinite)) return null;
    const estimate = variant / baseline;
    if (variant === 0 && variantVariance === 0) return null;
    const variance = variantVariance / (n2 * baseline ** 2) +
      variant ** 2 * control / (n1 * baseline ** 4);
    if (!(variance >= 0) || !Number.isFinite(variance)) return null;
    const critical = invNorm(1 - alpha / tails);
    const margin = critical * Math.sqrt(variance);
    return {
      uplift: estimate - 1,
      lower: Math.max(0, estimate - margin) - 1,
      upper: tails === 1 ? Infinity : estimate + margin - 1,
    };
  }
  if (c1 > n1 || c2 > n2) return null;
  const score = ratio => {
    let fitted;
    const linear = n1 + c2 + ratio * (n2 + c1);
    const discriminant = Math.max(0, linear * linear - 4 * ratio * (n1 + n2) * (c1 + c2));
    fitted = 2 * (c1 + c2) / (linear + Math.sqrt(discriminant));
    fitted = Math.min(fitted, 1, 1 / ratio);
    const variance = rateVariance(ratio * fitted, false) / n2 +
      ratio * ratio * rateVariance(fitted, false) / n1;
    const difference = variant - ratio * baseline;
    return variance > 0 ? difference / Math.sqrt(variance) :
      difference === 0 ? 0 : Math.sign(difference) * Infinity;
  };
  const critical = invNorm(1 - alpha / tails);
  const estimate = variant / baseline;
  const root = (left, right, target) => {
    for (let iteration = 0; iteration < 100; iteration++) {
      const middle = (left + right) / 2;
      if (score(middle) > target) left = middle;
      else right = middle;
    }
    return (left + right) / 2;
  };
  const lower = estimate === 0 ? 0 : root(0, estimate, critical);
  let bound = Math.max(1, estimate * 2);
  while (score(bound) > -critical && bound < 1e15) bound *= 2;
  const upper = tails === 1 ? Infinity : score(bound) > -critical ? Infinity : root(estimate, bound, -critical);
  return { uplift: estimate - 1, lower: lower - 1, upper: upper - 1 };
}

function sparseBinary(n1, c1, n2, c2) {
  const pooled = (c1 + c2) / (n1 + n2);
  return Math.min(n1, n2) * Math.min(pooled, 1 - pooled) < 5;
}

function fisherExactP(n1, c1, n2, c2, tails) {
  // Hypergeometric weights relative to the mode avoid huge binomial coefficients.
  const successes = c1 + c2;
  const failures = n1 + n2 - successes;
  const lower = Math.max(0, n2 - failures);
  const upper = Math.min(n2, successes);
  const mode = Math.min(upper, Math.max(lower, Math.floor((n2 + 1) * (successes + 1) / (n1 + n2 + 2))));
  const weights = [[mode, 1]];
  for (let x = mode, weight = 1; x < upper; x++) {
    weight *= ((successes - x) / (x + 1)) * ((n2 - x) / (failures - n2 + x + 1));
    if (weight === 0) break;
    weights.push([x + 1, weight]);
  }
  for (let x = mode, weight = 1; x > lower; x--) {
    weight *= (x / (successes - x + 1)) * ((failures - n2 + x) / (n2 - x + 1));
    if (weight === 0) break;
    weights.push([x - 1, weight]);
  }
  const observed = weights.find(([x]) => x === c2)?.[1] ?? 0;
  let entire = 0, extreme = 0;
  for (const [x, weight] of weights) {
    entire += weight;
    if (tails === 1 ? x >= c2 : weight <= observed * (1 + 1e-12)) extreme += weight;
  }
  return extreme / entire;
}

function logGamma(value) {
  const coefficients = [676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6,
    1.5056327351493116e-7];
  const shifted = value - 1;
  let series = 0.9999999999998099;
  coefficients.forEach((coefficient, index) => { series += coefficient / (shifted + index + 1); });
  const t = shifted + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (shifted + 0.5) * Math.log(t) - t + Math.log(series);
}

function betaFraction(a, b, x) {
  // Modified Lentz algorithm for the incomplete-beta continued fraction.
  const nonzero = value => Math.abs(value) < 1e-300 ? 1e-300 : value;
  let c = 1;
  let d = 1 / nonzero(1 - (a + b) * x / (a + 1));
  let fraction = d;
  for (let m = 1; m <= 200; m++) {
    const twice = 2 * m;
    let term = m * (b - m) * x / ((a + twice - 1) * (a + twice));
    d = 1 / nonzero(1 + term * d);
    c = nonzero(1 + term / c);
    fraction *= d * c;
    term = -(a + m) * (a + b + m) * x / ((a + twice) * (a + twice + 1));
    d = 1 / nonzero(1 + term * d);
    c = nonzero(1 + term / c);
    const change = d * c;
    fraction *= change;
    if (Math.abs(change - 1) < 1e-13) break;
  }
  return fraction;
}

function welchPValue(t, degrees, tails) {
  const a = degrees / 2, b = 0.5;
  const x = degrees / (degrees + t * t);
  const y = t * t / (degrees + t * t);
  if (y === 0) return tails === 1 ? 0.5 : 1;
  const logX = x < 0.5 ? Math.log(x) : Math.log1p(-y);
  const factor = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * logX + b * Math.log(y));
  const twoSided = Math.max(0, Math.min(1, x < (a + 1) / (a + b + 2)
    ? factor * betaFraction(a, b, x) / a : 1 - factor * betaFraction(b, a, y) / b));
  return tails === 2 ? twoSided : t < 0 ? 1 - twoSided / 2 : twoSided / 2;
}

function intervalText(interval) {
  if (!interval) return 'Unavailable';
  if (interval.uplift === null) return 'Undefined: control has no conversions';
  const endpoint = value => value === Infinity ? 'unbounded' : `${value > 0 ? '+' : ''}${fmt(value * 100, 2)}%`;
  return `${endpoint(interval.lower)} to ${endpoint(interval.upper)}`;
}
