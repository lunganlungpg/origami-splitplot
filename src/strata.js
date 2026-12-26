// Where is each effect estimated? Strata, degrees of freedom and error terms from the layout itself.
import { expand, nameOf } from "./formula.js";

const inside = (s, t) => s.length < t.length && s.every((x) => t.includes(x));

/** Class of every unit for a term: units with equal levels of all its factors share a number. */
function classes(units, term) {
  const seen = new Map();
  return units.map((u) => {
    const k = term.map((f) => u[f]).join("|");
    if (!seen.has(k)) seen.set(k, seen.size);
    return seen.get(k);
  });
}

/** Trace of the product of two averaging operators: sum of n_ij^2 / (n_i n_j) over the cells. */
function overlap(c, d) {
  const n = new Map();
  const [a, b] = [new Map(), new Map()];
  c.forEach((x, i) => {
    a.set(x, (a.get(x) ?? 0) + 1);
    b.set(d[i], (b.get(d[i]) ?? 0) + 1);
    const k = x * 100003 + d[i];
    n.set(k, (n.get(k) ?? 0) + 1);
  });
  let s = 0;
  for (const [k, m] of n) s += m ** 2 / (a.get(Math.floor(k / 100003)) * b.get(k % 100003));
  return s;
}

/**
 * Projections as sums of averaging operators. P_T = A_T - sum of P_U over all terms U inside T,
 * so each projection is a list of coefficients, one for each term.
 */
function projections(terms) {
  const out = new Map();
  for (const t of terms) {
    const c = new Map([[nameOf(t), 1]]);
    for (const u of terms)
      if (inside(u, t)) for (const [k, v] of out.get(nameOf(u))) c.set(k, (c.get(k) ?? 0) - v);
    out.set(nameOf(t), c);
  }
  return out;
}

/**
 * The skeleton of the analysis of variance.
 * design: { units: [{factor: level, ...}], blocks: 'block/plot', treatments: 'A*B' }
 * Returns strata with their degrees of freedom, the treatment terms estimated in each, and what is
 * left for the error. `share` is the part of the information on a term in this stratum (1 = all).
 */
export function skeleton({ units, blocks, treatments }) {
  const B = [[], ...expand(blocks)];
  const V = [[], ...expand(treatments)];
  const [PB, PV] = [projections(B), projections(V)];
  const [CB, CV] = [B, V].map((T) => new Map(T.map((t) => [nameOf(t), classes(units, t)])));
  const memo = new Map();
  const tr = (x, y, X, Y) => {
    const k = `${x}~${y}`;
    if (!memo.has(k)) memo.set(k, overlap(X.get(x), Y.get(y)));
    return memo.get(k);
  };
  const trace = (p, q, X, Y) => {
    let s = 0;
    for (const [a, x] of p) for (const [b, y] of q) if (x && y) s += x * y * tr(a, b, X, Y);
    return s;
  };
  const whole = (x) => Math.round(x * 1e6) / 1e6;
  const strata = B.slice(1).map((t) => {
    const p = PB.get(nameOf(t));
    const df = whole(trace(p, p, CB, CB));
    return { term: t, name: nameOf(t), df, pieces: new Set(CB.get(nameOf(t))).size, effects: [] };
  });
  for (const t of V.slice(1)) {
    const q = PV.get(nameOf(t));
    const df = whole(trace(q, q, CV, CV));
    for (const s of strata) {
      const share = df > 0 ? whole(trace(q, PB.get(s.name), CV, CB) / df) : 0;
      if (share > 1e-6) s.effects.push({ name: nameOf(t), term: t, df, share });
    }
  }
  for (const s of strata) s.errorDf = whole(s.df - s.effects.reduce((a, e) => a + e.df, 0));
  return strata.filter((s) => s.df > 0);
}

/** Expected mean square of each stratum: which variances add up in it, and how many times. */
export function meanSquares({ units, blocks }) {
  const B = expand(blocks);
  const size = (t) => units.length / new Set(classes(units, t)).size;
  return B.map((t) => ({
    name: nameOf(t),
    parts: B.filter((u) => nameOf(u) === nameOf(t) || inside(t, u)).map((u) => ({
      variance: nameOf(u),
      times: size(u),
    })),
  }));
}

/** Nesting diagram: terms by level, with a line where nothing lies between two terms. */
export function hasse(formula) {
  const T = [[], ...expand(formula)];
  const edges = [];
  for (const s of T)
    for (const t of T)
      if (inside(s, t) && !T.some((u) => inside(s, u) && inside(u, t)))
        edges.push([nameOf(s), nameOf(t)]);
  const depth = new Map();
  for (const t of T) {
    const up = edges.filter((e) => e[1] === nameOf(t)).map((e) => depth.get(e[0]) + 1);
    depth.set(nameOf(t), Math.max(0, ...up));
  }
  return { nodes: T.map((t) => ({ name: nameOf(t), depth: depth.get(nameOf(t)) })), edges };
}

/** Formulas for R: lme4 with random effects, and aov with strata. */
export function rFormulas({ blocks, treatments }) {
  const B = expand(blocks);
  const random = B.slice(0, -1).map((t) => `(1 | ${nameOf(t)})`);
  const fixed = treatments.replace(/\s+/g, "").replace(/\*/g, " * ");
  return {
    lmer: `lmer(y ~ ${[fixed, ...random].join(" + ")})`,
    aov: `aov(y ~ ${fixed} + Error(${B.slice(0, -1).map(nameOf).join(" + ")}))`,
  };
}

/** Sums of squares and F tests of one data set. Balanced layouts only. */
export function analyse(design, y) {
  const { units } = design;
  const S = skeleton(design);
  const mean = (c) => {
    const [s, n] = [[], []];
    c.forEach((k, i) => {
      s[k] = (s[k] ?? 0) + y[i];
      n[k] = (n[k] ?? 0) + 1;
    });
    return c.reduce((a, k) => a + s[k] ** 2 / n[k] ** 2, 0); // y' A y
  };
  const [B, V] = [design.blocks, design.treatments].map((f) => [[], ...expand(f)]);
  const squares = (T) => {
    const raw = new Map(T.map((t) => [nameOf(t), mean(classes(units, t))]));
    const P = projections(T);
    return new Map(
      [...P].map(([k, c]) => [k, [...c].reduce((a, [t, x]) => a + x * raw.get(t), 0)]),
    );
  };
  const [ssB, ssV] = [squares(B), squares(V)];
  return S.map((s) => {
    if (s.effects.some((e) => e.share < 1 - 1e-6))
      throw new Error("an effect is split over strata");
    const error = Math.max(0, ssB.get(s.name) - s.effects.reduce((a, e) => a + ssV.get(e.name), 0));
    const ms = s.errorDf > 0 ? error / s.errorDf : NaN;
    return {
      ...s,
      error,
      ms,
      effects: s.effects.map((e) => ({
        ...e,
        ss: ssV.get(e.name),
        F: ssV.get(e.name) / e.df / ms,
      })),
    };
  });
}
