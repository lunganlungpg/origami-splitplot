// The classical layouts, randomised, with the place of every unit in the field.

const range = (n) => Array.from({ length: n }, (_, i) => i);

export function random(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const normal = (u) => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
function shuffled(n, u) {
  const a = range(n);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(u() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * kinds: what each size means. Every maker returns { units, blocks, treatments, across }.
 * A unit has its factors and a rectangle x, y, w, h inside its block (block sides are 1).
 */
export const KINDS = {
  "split-plot": {
    text: "A is applied to large plots, for example irrigation. Each large plot is split for B.",
    sizes: { block: 4, A: 3, B: 4 },
    make({ block, A, B }, u) {
      const units = range(block).flatMap((b) => {
        const a = shuffled(A, u);
        return range(A).flatMap((m) => {
          const s = shuffled(B, u);
          return range(B).map((k) => ({
            block: b,
            plot: m,
            sub: k,
            A: a[m],
            B: s[k],
            at: [m / A, k / B, 1 / A, 1 / B],
          }));
        });
      });
      return { units, blocks: "block/plot/sub", treatments: "A*B" };
    },
  },
  "split-split-plot": {
    text: "The small plots are split once more for C, for example harvest dates.",
    sizes: { block: 3, A: 2, B: 3, C: 4 },
    make({ block, A, B, C }, u) {
      const units = range(block).flatMap((b) => {
        const a = shuffled(A, u);
        return range(A).flatMap((m) => {
          const s = shuffled(B, u);
          return range(B).flatMap((k) => {
            const c = shuffled(C, u);
            return range(C).map((l) => ({
              block: b,
              plot: m,
              sub: k,
              subsub: l,
              A: a[m],
              B: s[k],
              C: c[l],
              at: [(m + l / C) / A, k / B, 1 / A / C, 1 / B],
            }));
          });
        });
      });
      return { units, blocks: "block/plot/sub/subsub", treatments: "A*B*C" };
    },
  },
  "strip-plot": {
    text: "A runs in strips down the block, B in strips across it. Neither is inside the other.",
    sizes: { block: 4, A: 3, B: 4 },
    make({ block, A, B }, u) {
      const units = range(block).flatMap((b) => {
        const [a, s] = [shuffled(A, u), shuffled(B, u)];
        return range(A).flatMap((m) =>
          range(B).map((k) => ({
            block: b,
            down: m,
            across: k,
            A: a[m],
            B: s[k],
            at: [m / A, k / B, 1 / A, 1 / B],
          })),
        );
      });
      return { units, blocks: "block/(down*across)", treatments: "A*B" };
    },
  },
  "randomised blocks": {
    text: "Every combination of A and B gets its own plot, in random order. One error for all.",
    sizes: { block: 4, A: 3, B: 4 },
    make({ block, A, B }, u) {
      const units = range(block).flatMap((b) => {
        const t = shuffled(A * B, u);
        return range(A * B).map((k) => ({
          block: b,
          plot: k,
          A: Math.floor(t[k] / B),
          B: t[k] % B,
          at: [Math.floor(k / B) / A, (k % B) / B, 1 / A, 1 / B],
        }));
      });
      return { units, blocks: "block/plot", treatments: "A*B" };
    },
  },
  "samples in plots": {
    text: "Several samples from each plot. They are not replicates: the treatment was given to plots.",
    sizes: { block: 4, A: 4, sample: 3 },
    make({ block, A, sample }, u) {
      const units = range(block).flatMap((b) => {
        const a = shuffled(A, u);
        return range(A).flatMap((m) =>
          range(sample).map((k) => ({
            block: b,
            plot: m,
            sample: k,
            A: a[m],
            at: [m / A, k / sample, 1 / A, 1 / sample],
          })),
        );
      });
      return { units, blocks: "block/plot/sample", treatments: "A" };
    },
  },
  "Latin square": {
    text: "Rows and columns are both blocks. They cross, and every treatment is once in each.",
    sizes: { A: 5 },
    make({ A }, u) {
      const [r, c, t] = [shuffled(A, u), shuffled(A, u), shuffled(A, u)];
      const units = range(A * A).map((k) => {
        const [i, j] = [Math.floor(k / A), k % A];
        return { row: i, column: j, A: t[(r[i] + c[j]) % A], at: [j / A, i / A, 1 / A, 1 / A] };
      });
      return { units, blocks: "row*column", treatments: "A" };
    },
  },
};

export function make(kind, sizes = {}, seed = 1) {
  const k = KINDS[kind];
  if (!k) throw new Error(`unknown design ${kind}`);
  return { kind, ...k.make({ ...k.sizes, ...sizes }, random(seed)) };
}

/**
 * The field book: one line for each unit in the order of a walk through the field, with the levels
 * of the treatments and an empty column for the result. names: { A: ["dry", "wet"], ... } (optional).
 */
export function fieldBook(design, { names = {}, result = "y" } = {}) {
  const { units, treatments } = design;
  const factors = [...new Set(treatments.match(/\w+/g))];
  const places = Object.keys(units[0]).filter((k) => k !== "at" && !factors.includes(k));
  const cell = (x) => (/[",;\n]/.test(x) ? `"${String(x).replaceAll('"', '""')}"` : String(x));
  const level = (f, i) => {
    if (names[f] && names[f][i] === undefined) throw new Error(`${f} needs more names`);
    return names[f] ? names[f][i] : f + (i + 1);
  };
  const head = ["unit", ...places, ...factors, result];
  const rows = units.map((u, i) => [
    i + 1,
    ...places.map((k) => u[k] + 1),
    ...factors.map((f) => level(f, u[f])),
    "",
  ]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}

/** Random yields: one normal deviation for every piece of every stratum. sd: name -> value. */
export function simulate(design, terms, sd, u) {
  const y = design.units.map(() => 0);
  for (const t of terms) {
    const e = new Map();
    design.units.forEach((q, i) => {
      const k = t.map((f) => q[f]).join("|");
      if (!e.has(k)) e.set(k, normal(u) * (sd[t.join(":")] ?? 0));
      y[i] += e.get(k);
    });
  }
  return y;
}
