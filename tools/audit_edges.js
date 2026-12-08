// Dev audit (run in the test page): flood-fill the walkable area from the player and list every stretch of the
// map boundary the player can walk right up to — i.e. places where only the invisible bounds stop them.
// usage in console: await (async()=>{ eval(await (await fetch('/tools/audit_edges.js')).text()); return auditEdges(); })()
async function auditEdges(step = 1) {
  const G = DBG.G, W = G.world, S = W.S, V = G.player.pos.constructor;
  W.gridDirty = true;
  const blocked = (x, z) => {
    for (const y of [0.9, 1.6]) {
      const c = W.solidAt(new V(x, y, z));
      if (c && !(c.terrain && c.max.y < 3.2)) return true;
    }
    return false;
  };
  const N = Math.ceil(2 * S / step), idx = (i, j) => i * (N + 1) + j, seen = new Uint8Array((N + 1) * (N + 1));
  const toI = v => Math.round((v + S) / step);
  const q = [[toI(G.player.pos.x), toI(G.player.pos.z)]]; seen[idx(q[0][0], q[0][1])] = 1;
  const edge = [];
  while (q.length) {
    const [i, j] = q.pop(); const x = -S + i * step, z = -S + j * step;
    if (Math.abs(x) > S - 1.6 || Math.abs(z) > S - 1.6) edge.push([x, z]);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj; if (a < 0 || b < 0 || a > N || b > N || seen[idx(a, b)]) continue;
      const nx = -S + a * step, nz = -S + b * step; if (Math.abs(nx) >= S - 0.5 || Math.abs(nz) >= S - 0.5) continue;
      if (blocked(nx, nz)) continue; seen[idx(a, b)] = 1; q.push([a, b]);
    }
  }
  // group edge cells into runs per side
  const sides = { N: [], S: [], E: [], W: [] };
  for (const [x, z] of edge) { if (z < -S + 1.6) sides.N.push(x); else if (z > S - 1.6) sides.S.push(x); else if (x > S - 1.6) sides.E.push(z); else sides.W.push(z); }
  const runs = {};
  for (const k in sides) {
    const v = [...new Set(sides[k].map(Math.round))].sort((a, b) => a - b); const r = [];
    for (const t of v) { if (r.length && t - r[r.length - 1][1] <= 2) r[r.length - 1][1] = t; else r.push([t, t]); }
    if (r.length) runs[k] = r.filter(x => x[1] - x[0] >= 1);
  }
  return { S, theme: W.theme, runs };
}
