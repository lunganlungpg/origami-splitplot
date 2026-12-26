# Methods

## 1. Formulas

Block structures and treatments are written in the notation of Wilkinson and Rogers (1973). A term is a set of factors.

| Formula | Meaning | Terms |
| --- | --- | --- |
| `a/b` | b inside a | a, a:b |
| `a*b` | a and b crossed | a, b, a:b |
| `block/plot/sub` | split plot | block, block:plot, block:plot:sub |
| `block/(down*across)` | strip plot | block, block:down, block:across, block:down:across |
| `row*column` | Latin square | row, column, row:column |

## 2. Strata

For a term $T$ let $A_T$ be the matrix that replaces each value by the mean of its class (units with the same levels of all factors in $T$). $A_\emptyset$ gives the overall mean. In a balanced (orthogonal) block structure the projection of the stratum of $T$ is found by subtraction,

$$P_T = A_T - \sum_{U \subset T} P_U ,$$

over all terms $U$ of the formula that are properly inside $T$. These projections are orthogonal and add up to the identity (Nelder, 1965). The rank of $P_T$, its trace, is the number of degrees of freedom. The number of *pieces* is the number of classes of $T$.

The same rule applied to the treatment formula gives a projection $R_E$ for every treatment effect $E$.

**Where is an effect estimated?** The share of the information on $E$ in stratum $T$ is

$$\frac{\mathrm{tr}(R_E P_T)}{\mathrm{tr}(R_E)} .$$

If it is 1, the effect is estimated in that stratum alone, and the rest of the stratum is its error. In incomplete blocks an effect is split over two strata, and the program reports both shares. Nothing about the design is built into this calculation. It looks only at which unit has which level.

All matrices are combinations of averaging operators, and for two of them $\mathrm{tr}(A_F A_G) = \sum_{ij} n_{ij}^2 / (n_{i\cdot} n_{\cdot j})$ over the cells of a table. So the program counts and never builds a matrix.

## 3. Expected mean squares

Let every class of every term $U$ of the block formula have its own random deviation with variance $\sigma_U^2$. Then

$$\mathrm{E}(\mathrm{MS}_T) = \sum_{U \supseteq T} k_U\thinspace  \sigma_U^2 , \qquad k_U = \text{number of units in a class of } U .$$

For a split plot with $b$ small plots in each large one: $\sigma_{\text{small}}^2 + b\thinspace \sigma_{\text{large}}^2$ for the large plots and $\sigma_{\text{small}}^2$ for the small ones. That is why the F test of the factor on large plots needs the error of the large plots.

**One error for everything** uses $(SS_{\text{large}} + SS_{\text{small}})/(df_{\text{large}} + df_{\text{small}})$ instead. Its expectation is too small as soon as $\sigma_{\text{large}}^2 > 0$, and it claims too many degrees of freedom.

## 4. The price of splitting

$r$ blocks, $a$ levels of A, $b$ of B, total variance within blocks 1, of which a share $\rho$ lies between large pieces. Variance of a difference between two levels:

| | Split plot | All combinations in random order |
| --- | --- | --- |
| A | $2(1 - \rho + b\rho)/(rb)$ | $2/(rb)$ |
| B | $2(1 - \rho)/(ra)$ | $2/(ra)$ |

The second column assumes that the plots of a block are in completely random order, so that each has the full variance 1.

## 5. The drawing

Each stratum is a layer. Each piece is a box around its units, slightly smaller so that the pieces can be counted. Points are turned around the vertical axis and tilted; boxes are drawn layer by layer from the bottom, and within a layer from back to front, three visible faces each. This order is correct because boxes of one layer do not overlap and higher layers are seen from above.

## 6. Checks

Degrees of freedom are tested against the textbook formulas. F values, degrees of freedom and formulas for all six designs are compared with `aov` and `lme4::lmer` in R (`r/check.R`, also in the automatic tests). The two agree when all estimated variances are positive, and the example data were chosen that way. With a negative estimate `lmer` sets the variance to 0 and its F value differs from the analysis of variance.
