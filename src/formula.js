// Model formulas of Wilkinson and Rogers: a + b, a:b, a*b, a/b, brackets.

/** 'a/(b*c)' -> [['a'], ['a','b'], ['a','c'], ['a','b','c']]: terms as sorted lists of factors. */
export function expand(formula) {
  const tokens = formula.match(/[A-Za-z_.][\w.]*|[+:*/()]/g) ?? [];
  if (tokens.join("") !== formula.replace(/\s+/g, "")) throw new Error(`cannot read "${formula}"`);
  let i = 0;
  const key = (t) => t.join(":");
  const unique = (T) => [...new Map(T.map((t) => [key(t), t])).values()];
  const place = [...new Set(tokens)]; // factors keep the order in which the formula names them
  const join = (s, t) =>
    [...new Set([...s, ...t])].sort((x, y) => place.indexOf(x) - place.indexOf(y));
  const cross = (S, T) => S.flatMap((s) => T.map((t) => join(s, t)));
  const all = (S) => S.reduce(join, []);
  const LEVEL = { "+": 1, "*": 2, "/": 3, ":": 4 };
  const atom = () => {
    const t = tokens[i++];
    if (t === "(") {
      const e = parse(1);
      if (tokens[i++] !== ")") throw new Error(`a bracket is open in "${formula}"`);
      return e;
    }
    if (!t || t in LEVEL || t === ")") throw new Error(`a factor is missing in "${formula}"`);
    return [[t]];
  };
  const parse = (level) => {
    let S = atom();
    while (LEVEL[tokens[i]] >= level) {
      const op = tokens[i++];
      const T = parse(LEVEL[op] + 1);
      if (op === "+") S = [...S, ...T];
      else if (op === ":") S = cross(S, T);
      else if (op === "*") S = [...S, ...T, ...cross(S, T)];
      else S = [...S, ...cross([all(S)], T)];
      S = unique(S);
    }
    return S;
  };
  const S = parse(1);
  if (i < tokens.length) throw new Error(`cannot read "${formula}"`);
  return S.sort((a, b) => a.length - b.length);
}

export const nameOf = (term) => term.join(":") || "mean";
