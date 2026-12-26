// Boxes in three dimensions, turned and drawn as flat polygons. No library.

/**
 * The layout taken apart: one layer of boxes for every stratum. Pieces of a stratum are boxes with
 * a gap; `open` between 0 and 1 lifts the layers off each other.
 */
export function layers(design, strata, { open = 1, gap = 0.05, columns = 2 } = {}) {
  const block = (u) => ("block" in u ? u.block : 0);
  const n = new Set(design.units.map(block)).size;
  const cols = Math.min(columns, n);
  const rows = Math.ceil(n / cols);
  const out = [];
  strata.forEach((s, level) => {
    const pieces = new Map();
    for (const u of design.units) {
      const k = s.term.map((f) => u[f]).join("|");
      const [x, y] = [
        (block(u) % cols) * 1.12 + u.at[0],
        Math.floor(block(u) / cols) * 1.12 + u.at[1],
      ];
      const p = pieces.get(k) ?? {
        x0: Infinity,
        y0: Infinity,
        x1: -Infinity,
        y1: -Infinity,
        units: [],
      };
      p.x0 = Math.min(p.x0, x);
      p.y0 = Math.min(p.y0, y);
      p.x1 = Math.max(p.x1, x + u.at[2]);
      p.y1 = Math.max(p.y1, y + u.at[3]);
      p.units.push(u);
      pieces.set(k, p);
    }
    const thick = 0.1;
    const z = level * (thick + 0.012 + 0.62 * open);
    for (const p of pieces.values()) {
      const g = level ? (gap * Math.min(p.x1 - p.x0, p.y1 - p.y0, 0.4)) / 0.4 : 0;
      out.push({
        level,
        stratum: s,
        units: p.units,
        box: [p.x0 + g, p.y0 + g, z, p.x1 - g, p.y1 - g, z + thick],
      });
    }
  });
  const w = cols * 1.12 - 0.12;
  const d = rows * 1.12 - 0.12;
  return { boxes: out, centre: [w / 2, d / 2, ((strata.length - 1) * (0.112 + 0.62 * open)) / 2] };
}

/** Project a point: turn around the vertical axis, then tilt. Returns [x, y, depth]. */
export function project([x, y, z], [cx, cy, cz], turn, tilt) {
  const [a, b, c] = [x - cx, y - cy, z - cz];
  const [p, q] = [a * Math.cos(turn) - b * Math.sin(turn), a * Math.sin(turn) + b * Math.cos(turn)];
  return [p, q * Math.sin(tilt) - c * Math.cos(tilt), q * Math.cos(tilt) + c * Math.sin(tilt)];
}

/** The three visible faces of each box, those further away first. */
export function faces({ boxes, centre }, turn, tilt) {
  const out = [];
  const [s, c] = [Math.sin(turn), Math.cos(turn)];
  boxes.forEach((b, index) => {
    const [x0, y0, z0, x1, y1, z1] = b.box;
    const P = (x, y, z) => project([x, y, z], centre, turn, tilt);
    const mid = P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)[2];
    const side = [];
    side.push([c > 0 ? y1 : y0, "y"], [s > 0 ? x1 : x0, "x"]);
    for (const [v, axis] of side) {
      const pts =
        axis === "y"
          ? [P(x0, v, z0), P(x1, v, z0), P(x1, v, z1), P(x0, v, z1)]
          : [P(v, y0, z0), P(v, y1, z0), P(v, y1, z1), P(v, y0, z1)];
      out.push({ index, side: axis, points: pts, order: [b.level, mid, 0] });
    }
    out.push({
      index,
      side: "top",
      points: [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)],
      order: [b.level, mid, 1],
    });
  });
  return out.sort(
    (a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1] || a.order[2] - b.order[2],
  );
}
