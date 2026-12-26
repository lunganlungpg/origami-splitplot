# Compare the F values and degrees of freedom of the JavaScript package with aov and lme4.
here <- if (dir.exists("r")) "r" else "."
D <- read.csv(file.path(here, "data.csv"), stringsAsFactors = FALSE)
W <- read.csv(file.path(here, "expected.csv"), stringsAsFactors = FALSE)
names(D)[names(D) == "row"] <- "unit"; names(D)[names(D) == "row_"] <- "row"
use_lme4 <- requireNamespace("lme4", quietly = TRUE)
if (use_lme4) suppressMessages(library(lme4))
options(contrasts = c("contr.sum", "contr.poly"))
checked <- 0
for (k in unique(W$case)) {
  d <- D[D$case == k, ]
  for (f in setdiff(names(d), c("case", "unit", "y"))) d[[f]] <- factor(d[[f]])
  w <- W[W$case == k, ]
  tab <- do.call(rbind, lapply(summary(eval(parse(text = sub("^aov\\((.*)\\)$", "aov(\\1, data = d)", w$aov[1])))),
    function(s) { s <- s[[1]]; cbind(name = trimws(rownames(s)), df = s$Df, F = s[["F value"]], error = tail(s$Df, 1)) }))
  if (use_lme4) {
    m <- eval(parse(text = sub("^lmer\\((.*)\\)$", "lmer(\\1, data = d, control = lmerControl(optCtrl = list(ftol_abs = 1e-12, xtol_abs = 1e-10)))", w$lmer[1])))
    L <- anova(m)
  }
  for (i in seq_len(nrow(w))) {
    r <- tab[tab[, "name"] == w$effect[i], ]
    stopifnot(as.numeric(r["df"]) == w$df[i], as.numeric(r["error"]) == w$error_df[i],
              abs(as.numeric(r["F"]) / w$F[i] - 1) < 1e-6)
    if (use_lme4) stopifnot(abs(L[w$effect[i], "F value"] / w$F[i] - 1) < 1e-3)
    checked <- checked + 1
  }
}
cat(checked, "F tests agree with aov", if (use_lme4) "and lme4", "\n")
