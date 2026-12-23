/**
 * Bamboo Valley's map: hex tiles, the corners where huts go and the sides
 * where paths go. Pointy-top hexes in "doubled" integer coordinates, so every
 * corner has an exact key: a hex centre at axial (q, r) sits at X = 2q + r,
 * Y = 3r, and its corners are at (±1, ±1) and (0, ±2) from there.
 * (One X unit is √3/2 of a hex side, one Y unit is half a side.)
 */

export type Size = "small" | "large";

export interface Graph {
  hexes: { q: number; r: number; x: number; y: number }[];
  verts: { x: number; y: number }[];
  edges: [number, number][];
  /** The six corners of each hex, clockwise from the top. */
  hexVerts: number[][];
  vertHexes: number[][];
  vertEdges: number[][];
  vertNeighbors: number[][];
  /** Sides on the edge of the land, clockwise round the island from the top. */
  coast: number[];
}

const CORNERS: [number, number][] = [
  [0, -2],
  [1, -1],
  [1, 1],
  [0, 2],
  [-1, 1],
  [-1, -1],
];

function layout(size: Size): { q: number; r: number }[] {
  const out: { q: number; r: number }[] = [];
  if (size === "small") {
    for (let r = -2; r <= 2; r++) for (let q = -2; q <= 2; q++) if (Math.abs(q + r) <= 2) out.push({ q, r });
    return out;
  }
  // The bigger valley for 5–6 players: rows of 3, 4, 5, 6, 5, 4, 3.
  const rows = [3, 4, 5, 6, 5, 4, 3];
  rows.forEach((count, i) => {
    const r = i - 3;
    const start = Math.floor((-r - (count - 1)) / 2);
    for (let k = 0; k < count; k++) out.push({ q: start + k, r });
  });
  return out;
}

const cache = new Map<Size, Graph>();

export function graphFor(size: Size): Graph {
  const hit = cache.get(size);
  if (hit) return hit;
  const hexes = layout(size).map((h) => ({ ...h, x: 2 * h.q + h.r, y: 3 * h.r }));
  const verts: { x: number; y: number }[] = [];
  const vertKey = new Map<string, number>();
  const hexVerts = hexes.map((h) =>
    CORNERS.map(([dx, dy]) => {
      const x = h.x + dx;
      const y = h.y + dy;
      const key = `${x},${y}`;
      let v = vertKey.get(key);
      if (v === undefined) {
        v = verts.length;
        vertKey.set(key, v);
        verts.push({ x, y });
      }
      return v;
    }),
  );
  const edges: [number, number][] = [];
  const edgeKey = new Map<string, number>();
  const edgeHexes: number[][] = [];
  hexVerts.forEach((vs, h) =>
    vs.forEach((a, i) => {
      const b = vs[(i + 1) % 6];
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      let e = edgeKey.get(key);
      if (e === undefined) {
        e = edges.length;
        edgeKey.set(key, e);
        edges.push(a < b ? [a, b] : [b, a]);
        edgeHexes.push([]);
      }
      edgeHexes[e].push(h);
    }),
  );
  const vertHexes = verts.map(() => [] as number[]);
  hexVerts.forEach((vs, h) => vs.forEach((v) => vertHexes[v].push(h)));
  const vertEdges = verts.map(() => [] as number[]);
  edges.forEach(([a, b], e) => {
    vertEdges[a].push(e);
    vertEdges[b].push(e);
  });
  const vertNeighbors = vertEdges.map((es, v) => es.map((e) => (edges[e][0] === v ? edges[e][1] : edges[e][0])));
  // Coastal sides, in order of their angle round the middle of the island.
  const cx = hexes.reduce((s, h) => s + h.x, 0) / hexes.length;
  const cy = hexes.reduce((s, h) => s + h.y, 0) / hexes.length;
  const coast = edges
    .map((_, e) => e)
    .filter((e) => edgeHexes[e].length === 1)
    .map((e) => {
      const [a, b] = edges[e];
      const mx = (verts[a].x + verts[b].x) / 2 - cx;
      const my = ((verts[a].y + verts[b].y) / 2 - cy) * 0.577;
      return { e, angle: Math.atan2(mx, -my) };
    })
    .sort((p, q) => ((p.angle + 2 * Math.PI) % (2 * Math.PI)) - ((q.angle + 2 * Math.PI) % (2 * Math.PI)))
    .map((p) => p.e);
  const graph = { hexes, verts, edges, hexVerts, vertHexes, vertEdges, vertNeighbors, coast };
  cache.set(size, graph);
  return graph;
}
