import assert from "node:assert/strict";
import { test } from "node:test";
import * as O from "../src/index.js";

const names = (f) => O.expand(f).map(O.nameOf);
const find = (S, effect) => S.find((s) => s.effects.some((e) => e.name === effect));
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

test("formulas follow the rules of Wilkinson and Rogers", () => {
  assert.deepEqual(names("a*b*c"), ["a", "b", "c", "a:b", "a:c", "b:c", "a:b:c"]);
  assert.deepEqual(names("block/plot/sub"), ["block", "block:plot", "block:plot:sub"]);
  assert.deepEqual(names("block/(row*col)"), ["block", "block:row", "block:col", "block:row:col"]);
  assert.deepEqual(names("(a+b):c"), ["a:c", "b:c"]);
  assert.deepEqual(names("(a*b)/c"), ["a", "b", "a:b", "a:b:c"]);
  assert.deepEqual(names("a + a:b + b:a"), ["a", "a:b"]);
  for (const bad of ["a*", "(a+b", "a b", "a ^ b", "a)"]) assert.throws(() => O.expand(bad));
});

test("split plot: degrees of freedom from the textbook", () => {
  const [r, a, b] = [5, 3, 4];
  const S = O.skeleton(O.make("split-plot", { block: r, A: a, B: b }));
  assert.deepEqual(
    S.map((s) => [s.name, s.pieces, s.df, s.errorDf]),
    [
      ["block", r, r - 1, r - 1],
      ["block:plot", r * a, r * (a - 1), (r - 1) * (a - 1)],
      ["block:plot:sub", r * a * b, r * a * (b - 1), a * (r - 1) * (b - 1)],
    ],
  );
  assert.equal(find(S, "A").name, "block:plot");
  assert.equal(find(S, "B").name, "block:plot:sub");
  assert.equal(find(S, "A:B").name, "block:plot:sub");
});

test("strip plot: three errors", () => {
  const [r, a, b] = [4, 3, 5];
  const S = O.skeleton(O.make("strip-plot", { block: r, A: a, B: b }));
  assert.equal(find(S, "A").errorDf, (r - 1) * (a - 1));
  assert.equal(find(S, "B").errorDf, (r - 1) * (b - 1));
  assert.equal(find(S, "A:B").errorDf, (r - 1) * (a - 1) * (b - 1));
});

test("split-split plot, blocks, samples, Latin square", () => {
  const [r, a, b, c] = [3, 2, 3, 4];
  const S = O.skeleton(O.make("split-split-plot", { block: r, A: a, B: b, C: c }));
  assert.equal(find(S, "A").errorDf, (r - 1) * (a - 1));
  assert.equal(find(S, "A:B").errorDf, a * (r - 1) * (b - 1));
  assert.equal(find(S, "A:B:C").errorDf, a * b * (r - 1) * (c - 1));
  const R = O.skeleton(O.make("randomised blocks", { block: 4, A: 3, B: 4 }));
  assert.equal(find(R, "A").errorDf, 33);
  const P = O.skeleton(O.make("samples in plots", { block: 4, A: 4, sample: 5 }));
  assert.equal(find(P, "A").errorDf, 9);
  assert.equal(P.at(-1).effects.length, 0);
  const L = O.skeleton(O.make("Latin square", { A: 6 }));
  assert.equal(find(L, "A").errorDf, 20);
});

test("the degrees of freedom always add up", () => {
  for (const kind of Object.keys(O.KINDS))
    for (let seed = 1; seed < 4; seed++) {
      const d = O.make(kind, {}, seed);
      const S = O.skeleton(d);
      assert.equal(
        S.reduce((s, x) => s + x.df, 0),
        d.units.length - 1,
      );
      for (const s of S)
        assert.equal(s.errorDf + s.effects.reduce((a, e) => a + e.df * e.share, 0), s.df);
    }
});

test("a treatment that is not balanced is split over two strata", () => {
  // three treatments in blocks of two: 3/4 of the information within blocks, 1/4 between
  const units = [
    ["a", "b"],
    ["a", "c"],
    ["b", "c"],
  ].flatMap((t, block) => t.map((A, plot) => ({ block, plot, A })));
  const S = O.skeleton({ units, blocks: "block/plot", treatments: "A" });
  near(S[0].effects[0].share, 0.25, 1e-6);
  near(S[1].effects[0].share, 0.75, 1e-6);
});

test("mean squares have the stated expectation", () => {
  const d = O.make("split-plot");
  const terms = O.expand(d.blocks);
  const sd = { block: 1, "block:plot": 0.8, "block:plot:sub": 0.5 };
  const u = O.random(5);
  const sum = [0, 0, 0];
  const runs = 4000;
  for (let k = 0; k < runs; k++)
    O.analyse(d, O.simulate(d, terms, sd, u)).forEach((s, i) => (sum[i] += s.ms / runs));
  O.meanSquares(d).forEach((m, i) => {
    const want = m.parts.reduce((s, p) => s + p.times * sd[p.variance] ** 2, 0);
    assert.ok(Math.abs(sum[i] / want - 1) < 0.05, `${m.name}: ${sum[i]} instead of ${want}`);
  });
});

test("nesting diagram", () => {
  const h = O.hasse("block/(row*col)");
  assert.equal(h.nodes.length, 5);
  assert.deepEqual(h.nodes.find((n) => n.name === "block:row:col").depth, 3);
  assert.equal(h.edges.length, 5);
});

test("R formulas", () => {
  assert.equal(
    O.rFormulas(O.make("split-plot")).lmer,
    "lmer(y ~ A * B + (1 | block) + (1 | block:plot))",
  );
  assert.equal(O.rFormulas(O.make("Latin square")).aov, "aov(y ~ A + Error(row + column))");
});

test("boxes: one for each piece, none overlap, layers in order", () => {
  for (const kind of Object.keys(O.KINDS)) {
    const d = O.make(kind);
    const S = O.skeleton(d);
    const L = O.layers(d, S);
    S.forEach((s, level) => {
      const B = L.boxes.filter((b) => b.level === level);
      assert.equal(B.length, s.pieces);
      assert.equal(
        B.reduce((n, b) => n + b.units.length, 0),
        d.units.length,
      );
      B.forEach((p, i) =>
        B.slice(i + 1).forEach((q) => {
          const apart = [0, 1].some(
            (k) => p.box[k + 3] <= q.box[k] + 1e-9 || q.box[k + 3] <= p.box[k] + 1e-9,
          );
          assert.ok(apart, `${kind}: boxes overlap`);
        }),
      );
    });
    const F = O.faces(L, 0.6, 0.6);
    assert.equal(F.length, 3 * L.boxes.length);
    assert.ok(F.every((f) => f.points.flat().every(Number.isFinite)));
  }
});

test("turning keeps lengths", () => {
  const p = O.project([1, 2, 3], [0, 0, 0], 0.7, 0.4);
  near(Math.hypot(...p), Math.hypot(1, 2, 3));
});

test("F distribution against printed tables", () => {
  near(O.criticalF(2, 6), 5.1433, 2e-3);
  near(O.criticalF(3, 27), 2.9604, 2e-3);
  near(O.criticalF(1, 1), 161.45, 0.5);
  near(O.tailF(4.1028, 2, 10), 0.05, 1e-4);
});

test("the field book has every unit once and fits the formulas", () => {
  for (const kind of Object.keys(O.KINDS)) {
    const d = O.make(kind, {}, 3);
    const [head, ...rows] = O.fieldBook(d)
      .trim()
      .split("\n")
      .map((l) => l.split(","));
    assert.equal(rows.length, d.units.length);
    assert.ok(rows.every((r) => r.length === head.length));
    // every factor of the formulas for R is a column, and the units are different
    const used = (d.blocks + "*" + d.treatments).match(/\w+/g);
    assert.ok(used.every((f) => head.includes(f)));
    const places = d.blocks.match(/\w+/g).map((f) => head.indexOf(f));
    assert.equal(new Set(rows.map((r) => places.map((i) => r[i]).join())).size, rows.length);
    const a = head.indexOf("A");
    rows.forEach((r, i) => assert.equal(r[a], "A" + (d.units[i].A + 1)));
  }
  const names = { A: ["dry", "wet, often", "wet"] };
  assert.match(O.fieldBook(O.make("split-plot"), { names, result: "yield" }), /"wet, often"/);
  assert.throws(() => O.fieldBook(O.make("split-plot"), { names: { A: ["dry"] } }), /more names/);
});
