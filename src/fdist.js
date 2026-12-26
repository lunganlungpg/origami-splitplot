// The F distribution, by numerical integration of the beta density.

/** Probability that a value of the F(a, b) distribution exceeds x. */
export function tailF(x, a, b) {
  if (x <= 0) return 1;
  const z = b / (b + a * x);
  // substitute t = sin^2(s): the integrand is then bounded for all degrees of freedom
  const n = 2000;
  const top = Math.asin(Math.sqrt(z));
  const f = (s) => Math.sin(s) ** (b - 1) * Math.cos(s) ** (a - 1);
  const area = (to) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += f(((i + 0.5) / n) * to);
    return (sum / n) * to;
  };
  return area(top) / area(Math.PI / 2);
}

/** Value that F(a, b) exceeds with probability alpha. */
export function criticalF(a, b, alpha = 0.05) {
  let [lo, hi] = [0, 1];
  while (tailF(hi, a, b) > alpha) hi *= 2;
  for (let k = 0; k < 40; k++) {
    const m = (lo + hi) / 2;
    if (tailF(m, a, b) > alpha) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}
