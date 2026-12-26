![origami-splitplot](assets/banner.svg)

[![tests](https://github.com/lunganlungpg/origami-splitplot/actions/workflows/tests.yml/badge.svg)](https://github.com/lunganlungpg/origami-splitplot/actions/workflows/tests.yml)

Irrigation goes to large plots, varieties to small ones. Which error belongs to which effect? This tool takes split plots, strip plots and their relatives apart in three dimensions: one layer for each error term, with exactly the pieces that were randomised. Click a line of the analysis of variance and its layer lights up. The formula for R is written next to it.

**[Take one apart in the browser](https://lunganlungpg.github.io/origami-splitplot/)** · [Maths](docs/methods.md)

![Three layouts with 48 plots, taken apart](assets/layers.svg)

The same 48 plots and the same treatments. On the left one error for everything, in the middle two, on the right three.

## Quick start

No dependencies. Node 20 or later, or a browser.

```bash
git clone https://github.com/lunganlungpg/origami-splitplot
cd origami-splitplot
npm install && npm test
node examples/run.js      # rebuilds results/ and assets/, about a minute
Rscript r/check.R         # compares with aov and, if installed, lme4
```

```js
import * as origami from "./src/index.js";

const design = origami.make("split-plot", { block: 4, A: 3, B: 4 }, 1);
for (const s of origami.skeleton(design))
  console.log(s.name, s.pieces, "pieces:", s.effects.map((e) => e.name).join(", ") || "-", "| error df", s.errorDf);
console.log(origami.rFormulas(design).lmer);

// your own layout: any list of units with their factors
const units = [["a", "b"], ["a", "c"], ["b", "c"]].flatMap((t, block) => t.map((A, plot) => ({ block, plot, A })));
console.log(origami.skeleton({ units, blocks: "block/plot", treatments: "A" })[1].effects);
```

## What came out

| Layout (4 blocks, A with 3, B with 4 levels) | Error for A | Error for B | Error for A × B |
| --- | --- | --- | --- |
| All combinations in random order | 33 df | 33 df | 33 df |
| Split plot | **12 pieces, 6 df** | 48 pieces, 27 df | 48 pieces, 27 df |
| Strip plot | **12 pieces, 6 df** | 16 pieces, 9 df | 48 pieces, 18 df |

- **The wrong error is dangerous.** If 30 % of the variance lies between the large plots and everything is tested with one error, a factor without effect is declared significant in 22 % of the trials instead of 5 % (20 000 simulated trials).
- **Samples are worse.** With ten samples from each plot, treated as if they were ten plots, it is 60 %. With half of the variance between plots, 77 %.
- **Splitting has a price.** With the same 30 % the standard error of a comparison of irrigations is 38 % larger than in a trial with full randomisation, and that of varieties 16 % smaller. Split because you must, or because you care about B.
- **The strata come from the layout, not from a list.** The program finds them by counting which unit has which level. So it also handles your own layouts, and shows when an effect is spread over two strata, as in incomplete blocks (three quarters within, one quarter between, for three treatments in pairs).
- **It agrees with R.** 18 F tests in six designs give the same values as `aov` and `lme4`.

```mermaid
flowchart LR
  B["blocks: block/plot/sub"] --> S[Strata]
  T["treatments: A*B"] --> S
  U[Layout] --> S
  S --> A[Degrees of freedom, errors]
  S --> L[Layers of boxes]
  S --> R[lmer and aov formulas]
  A <--> L
```

## Limits

- Strata and F tests are for balanced layouts. With lost plots use `lmer` with the formula shown.
- The first plan was a figure with the three.js library. About 100 lines of geometry were enough, so the page is one file and works offline.
- The page draws up to about 200 small plots. More becomes slow and hard to see.

## References

- Bailey, R. A. (2008). *Design of Comparative Experiments*. Cambridge University Press.
- Bates, D., Mächler, M., Bolker, B. and Walker, S. (2015). Fitting linear mixed-effects models using lme4. *Journal of Statistical Software* 67(1), 1–48.
- Hurlbert, S. H. (1984). Pseudoreplication and the design of ecological field experiments. *Ecological Monographs* 54, 187–211.
- Nelder, J. A. (1965). The analysis of randomized experiments with orthogonal block structure. *Proceedings of the Royal Society A* 283, 147–178.
- Wilkinson, G. N. and Rogers, C. E. (1973). Symbolic description of factorial models for analysis of variance. *Applied Statistics* 22, 392–399.

MIT licence. To cite, see [CITATION.cff](CITATION.cff).
