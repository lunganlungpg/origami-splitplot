// Rebuild results/ and assets/: node examples/run.js [--quick]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as O from "../src/index.js";
import { BLUE, GREEN, ORANGE, QUICK, ROOT, save, table, text } from "./figs.js";

const RUNS = QUICK ? 200 : 20000;

// 1. Skeletons of all designs
table(
  "skeletons",
  Object.keys(O.KINDS).flatMap((kind) =>
    O.skeleton(O.make(kind)).map((s) => ({
      design: kind,
      stratum: s.name,
      pieces: s.pieces,
      df: s.df,
      effects: s.effects.map((e) => `${e.name} (${e.df})`).join(" ") || "-",
      error_df: s.errorDf,
    })),
  ),
);

// 2. What happens with the wrong error term?
{
  const rows = [];
  const cases = [
    ["split-plot", { block: 4, A: 3, B: 4 }, "block:plot", "A"],
    ["samples in plots", { block: 4, A: 4, sample: 3 }, "block:plot", "A"],
    ["samples in plots", { block: 4, A: 4, sample: 10 }, "block:plot", "A"],
  ];
  for (const [kind, sizes, big, effect] of cases)
    for (const share of [0, 0.1, 0.3, 0.5]) {
      const d = O.make(kind, sizes);
      const terms = O.expand(d.blocks);
      const fine = O.nameOf(terms.at(-1));
      const sd = { block: 1, [big]: Math.sqrt(share), [fine]: Math.sqrt(1 - share) };
      const u = O.random(7);
      const S = O.skeleton(d);
      const own = S.find((s) => s.name === big);
      const wrong = S.at(-1);
      const df = own.effects.find((e) => e.name === effect).df;
      const [c1, c2] = [O.criticalF(df, own.errorDf), O.criticalF(df, wrong.errorDf + own.errorDf)];
      let [right, bad] = [0, 0];
      for (let k = 0; k < RUNS; k++) {
        const T = O.analyse(d, O.simulate(d, terms, sd, u));
        const a = T.find((s) => s.name === big);
        const ss = a.effects.find((e) => e.name === effect).ss / df;
        const pooled = (a.error + T.at(-1).error) / (own.errorDf + wrong.errorDf);
        right += ss / a.ms > c1;
        bad += ss / pooled > c2;
      }
      rows.push({
        design: kind + (sizes.sample ? `, ${sizes.sample} samples` : ""),
        variance_between_large_pieces: share,
        false_alarms_right_error: right / RUNS,
        false_alarms_one_error: bad / RUNS,
      });
    }
  table("wrong_error", rows, 3);
}

// 3. What does splitting cost? Same 48 plots, same land.
{
  const rows = [];
  const [r, a, b] = [4, 3, 4];
  for (const share of [0, 0.2, 0.4, 0.6]) {
    const [big, small] = [share, 1 - share];
    // variances of differences between two means, from the expected mean squares
    const split = {
      A: (2 * (small + b * big)) / (r * b),
      B: (2 * small) / (r * a),
      AB: (2 * small) / r,
    };
    const blocks = { A: 2 / (r * b), B: 2 / (r * a), AB: 2 / r };
    rows.push({
      variance_between_large_pieces: share,
      se_A_split: Math.sqrt(split.A),
      se_A_blocks: Math.sqrt(blocks.A),
      se_B_split: Math.sqrt(split.B),
      se_B_blocks: Math.sqrt(blocks.B),
      error_df_A_split: (r - 1) * (a - 1),
      error_df_A_blocks: (r - 1) * (a * b - 1),
    });
  }
  table("price", rows, 3);
}

// 4. Cases for the comparison with R
if (!QUICK) {
  const lines = ["case,row,block,plot,sub,subsub,down,across,sample,row_,column,A,B,C,y"];
  const want = ["case,aov,lmer,effect,df,error_df,F"];
  for (const [i, kind] of Object.keys(O.KINDS).entries()) {
    const d = O.make(kind, {}, 3);
    const terms = O.expand(d.blocks);
    const sd = Object.fromEntries(terms.map((t, k) => [O.nameOf(t), 2 - 0.4 * k]));
    let y;
    let T;
    let seed = 11 + i;
    const good = () =>
      T.every((s, k) => {
        const next = O.meanSquares(d)[k].parts;
        return next.length === 1 || s.ms > 1.3 * Math.max(...T.slice(k + 1).map((t) => t.ms));
      });
    do {
      y = O.simulate(d, terms, sd, O.random(seed++));
      T = O.analyse(d, y);
    } while (!good()); // positive variance estimates, so that lmer and aov must agree
    d.units.forEach((q, j) =>
      lines.push(
        [
          kind,
          j,
          ...[
            "block",
            "plot",
            "sub",
            "subsub",
            "down",
            "across",
            "sample",
            "row",
            "column",
            "A",
            "B",
            "C",
          ].map((f) => q[f] ?? ""),
          y[j].toFixed(8),
        ].join(","),
      ),
    );
    const R = O.rFormulas(d);
    for (const s of T)
      for (const e of s.effects)
        want.push(
          [kind, `"${R.aov}"`, `"${R.lmer}"`, e.name, e.df, s.errorDf, e.F.toFixed(8)].join(","),
        );
  }
  mkdirSync(join(ROOT, "r"), { recursive: true });
  writeFileSync(join(ROOT, "r", "data.csv"), lines.join("\n") + "\n");
  writeFileSync(join(ROOT, "r", "expected.csv"), want.join("\n") + "\n");
}

// 5. Figure: three designs taken apart
if (!QUICK) {
  const COLOURS = [BLUE, ORANGE, GREEN, "#8a63b8", "#c9a227"];
  const draw = (kind, sizes) => {
    const d = O.make(kind, sizes, 2);
    const S = O.skeleton(d);
    const L = O.layers(d, S, { open: 1.75 });
    const F = O.faces(L, 0.55, 0.62);
    const pts = F.flatMap((f) => f.points);
    const [x0, x1] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
    const [y0, y1] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
    const [w, h] = [300, 390];
    const k = Math.min((w - 20) / (x1 - x0), (h - 90) / (y1 - y0));
    const at = (p) =>
      `${(w / 2 + (p[0] - (x0 + x1) / 2) * k).toFixed(1)} ${(34 + (p[1] - y0) * k).toFixed(1)}`;
    let svg = text(w / 2, 18, kind, { size: 14, anchor: "middle" });
    for (const f of F) {
      const b = L.boxes[f.index];
      const main = b.stratum.effects[0]?.name.split(":").at(-1);
      const colour = main ? COLOURS[b.units[0][main] % COLOURS.length] : "#b9b6ab";
      const light = { top: 1, y: 0.8, x: 0.62 }[f.side];
      svg += `<path d="M${f.points.map(at).join("L")}Z" fill="${colour}" stroke="#fff" stroke-width=".6"/>`;
      if (light < 1)
        svg += `<path d="M${f.points.map(at).join("L")}Z" fill="#191919" opacity="${(1 - light).toFixed(2)}"/>`;
    }
    const lines = S.toReversed().map(
      (s) => `${s.pieces} pieces: ${s.effects.map((e) => e.name).join(", ") || "blocks"}`,
    );
    lines.forEach(
      (t, i) =>
        (svg += text(w / 2, h - 34 + 15 * (i - lines.length + 3), t, {
          size: 11,
          anchor: "middle",
          fill: "#5f5f5f",
        })),
    );
    return { svg, w, h: h + 12 };
  };
  save("layers", [draw("randomised blocks"), draw("split-plot"), draw("strip-plot")]);
}
