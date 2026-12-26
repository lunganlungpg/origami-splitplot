// Small helpers for result tables and plain SVG figures, without dependencies.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const QUICK = process.argv.includes("--quick");
export const BLUE = "#257de0";
export const ORANGE = "#e0601f";
export const GREEN = "#009e7f";
export const PURPLE = "#8a63b8";
export const GREY = "#8a8a8a";

const put = (path, text) => {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), text);
};

/** Write rows to results/<name>.csv (not in quick mode) and print them. */
export function table(name, rows, digits = 5) {
  const show = (x) => (typeof x === "number" ? String(+x.toPrecision(digits)) : String(x));
  const cell = (t) => (/[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
  const keys = Object.keys(rows[0]);
  if (!QUICK)
    put(
      `results/${name}.csv`,
      [keys, ...rows.map((r) => keys.map((k) => cell(show(r[k]))))]
        .map((r) => r.join(","))
        .join("\n") + "\n",
    );
  console.log(`\n${name}`);
  for (const r of rows) console.log("  " + keys.map((k) => `${k}=${show(r[k])}`).join("  "));
}

/** Round axis marks between a and b. */
export function ticks(a, b, n = 5) {
  const raw = (b - a) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find((k) => k * p >= raw * 0.999) * p;
  const out = [];
  for (let t = Math.ceil(a / step - 1e-9) * step; t <= b + step * 1e-9; t += step)
    out.push(+t.toPrecision(12));
  return out;
}

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const text = (x, y, t, { size = 12, anchor = "start", fill = "#191919", bold } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${fill}"${bold ? ' font-weight="600"' : ""}>${esc(t)}</text>`;

/**
 * One panel with lines, dots or bars.
 * o: {w, h, x:[a,b], y:[a,b], title, xl, yl, series:[{name,color,pts,dots,dash,bar,area}], marks:[{x|y,label}], xt, yt, fx, fy, legend:'tl'|'tr'|'bl'|'br'}
 */
export function panel(o) {
  const { w = 420, h = 300 } = o;
  const [L, R, T, B] = [54, 14, 34, 44];
  const X = (v) => L + ((v - o.x[0]) / (o.x[1] - o.x[0])) * (w - L - R);
  const Y = (v) => h - B - ((v - o.y[0]) / (o.y[1] - o.y[0])) * (h - B - T);
  const cl = (v) => Math.max(o.y[0], Math.min(o.y[1], v));
  const f = (n) => n.toFixed(1);
  const minus = (t) => String(+(+t).toPrecision(6)).replace("-", "−");
  let s = o.title ? text((L + w - R) / 2, 18, o.title, { size: 14, anchor: "middle" }) : "";
  for (const t of o.yt ?? ticks(...o.y))
    s +=
      `<line x1="${L}" x2="${w - R}" y1="${f(Y(t))}" y2="${f(Y(t))}" stroke="#e7e7e7"/>` +
      text(L - 7, f(Y(t) + 4), (o.fy ?? minus)(t), { anchor: "end", fill: "#5f5f5f", size: 11 });
  for (const t of o.xt ?? ticks(...o.x))
    s += text(f(X(t)), h - B + 17, (o.fx ?? minus)(t), {
      anchor: "middle",
      fill: "#5f5f5f",
      size: 11,
    });
  for (const m of o.marks ?? []) {
    if ("x" in m)
      s +=
        `<line x1="${f(X(m.x))}" x2="${f(X(m.x))}" y1="${T}" y2="${h - B}" stroke="#8a8a8a" stroke-dasharray="4 3"/>` +
        text(f(X(m.x) + (m.left ? -5 : 5)), T + (m.dy ?? 11), m.label ?? "", {
          size: 11,
          anchor: m.left ? "end" : "start",
        });
    else
      s +=
        `<line x1="${L}" x2="${w - R}" y1="${f(Y(m.y))}" y2="${f(Y(m.y))}" stroke="#8a8a8a" stroke-dasharray="4 3"/>` +
        text(w - R - 2, f(Y(m.y) - 5), m.label ?? "", { size: 11, anchor: "end" });
  }
  for (const q of o.series) {
    const p = q.pts.filter((a) => Number.isFinite(a[1]));
    if (q.bar)
      for (const a of p)
        s += `<rect x="${f(X(a[0] - q.bar / 2) + 1)}" y="${f(Y(Math.max(a[1], 0)))}" width="${f(Math.max(1, X(a[0] + q.bar / 2) - X(a[0] - q.bar / 2) - 2))}" height="${f(Math.abs(Y(a[1]) - Y(Math.max(o.y[0], 0))))}" fill="${a[2] ?? q.color}"/>`;
    else if (!q.dots || q.line)
      s += `<path d="${p.map((a, i) => (i ? "L" : "M") + f(X(a[0])) + " " + f(Y(cl(a[1])))).join("")}" fill="none" stroke="${q.color}" stroke-width="2"${q.dash ? ' stroke-dasharray="6 4"' : ""}/>`;
    if (q.dots)
      for (const a of p)
        s += `<circle cx="${f(X(a[0]))}" cy="${f(Y(cl(a[1])))}" r="${q.r ?? 4}" fill="${a[2] ?? q.color}" stroke="#fff"/>`;
  }
  s += `<line x1="${L}" x2="${w - R}" y1="${h - B}" y2="${h - B}" stroke="#191919"/>`;
  if (o.xl) s += text((L + w - R) / 2, h - 8, o.xl, { anchor: "middle" });
  if (o.yl)
    s += `<text transform="translate(13 ${(T + h - B) / 2}) rotate(-90)" font-size="12" text-anchor="middle" fill="#191919">${esc(o.yl)}</text>`;
  const named = o.series.filter((q) => q.name);
  if (named.length > 1) {
    const pos = o.legend ?? "tr";
    const lw = 26 + 6.4 * Math.max(...named.map((q) => q.name.length));
    const x0 = pos[1] === "l" ? L + 8 : w - R - lw - 4;
    const y0 = pos[0] === "t" ? T + 10 : h - B - 16 * named.length - 2;
    s += `<rect x="${x0 - 4}" y="${y0 - 9}" width="${lw + 6}" height="${16 * named.length + 4}" fill="#fff" opacity="0.85"/>`;
    named.forEach((q, i) => {
      const y = y0 + 16 * i;
      s +=
        q.dots && !q.line
          ? `<circle cx="${x0 + 9}" cy="${y}" r="4" fill="${q.color}"/>`
          : `<line x1="${x0}" x2="${x0 + 18}" y1="${y}" y2="${y}" stroke="${q.color}" stroke-width="${q.bar ? 9 : 2.4}"${q.dash ? ' stroke-dasharray="5 3"' : ""}/>`;
      s += text(x0 + 24, y + 4, q.name, { size: 11 });
    });
  }
  return { svg: s, w, h };
}

/** Put panels (or {svg,w,h} pieces) side by side and save assets/<name>.svg. */
export function save(name, parts, { cols = parts.length, gap = 10 } = {}) {
  if (QUICK) return;
  let x = 0;
  let y = 0;
  let row = 0;
  let W = 0;
  let body = "";
  parts.forEach((p, i) => {
    if (i && i % cols === 0) {
      x = 0;
      y += row + gap;
      row = 0;
    }
    body += `<g transform="translate(${x} ${y})">${p.svg}</g>`;
    x += p.w + gap;
    W = Math.max(W, x - gap);
    row = Math.max(row, p.h);
  });
  const H = y + row;
  put(
    `assets/${name}.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="'DejaVu Sans',Verdana,sans-serif" role="img" aria-label="${esc(name)}"><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>\n`,
  );
}
