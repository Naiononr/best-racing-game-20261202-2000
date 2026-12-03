// The circuit: a closed Catmull-Rom spline through the control points, sampled into a
// dense centreline. Everything about laps and positions is measured along that line, so a
// car only banks progress while it is near the asphalt — cutting across the infield earns
// nothing.
import { CONTROL, TRACK_HALF } from './config.js';

/** Samples per spline segment: the centreline ends up a few pixels between samples. */
const SAMPLES_PER_SEGMENT = 14;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const count = pts.length;
  // Cumulative distance along the line, and the total lap length.
  const dist = new Float64Array(count + 1);
  for (let i = 1; i <= count; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % count];
    dist[i] = dist[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = dist[count];
  const spacing = length / count;

  // Tangent angle at each sample, from its neighbours.
  const angle = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    angle[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
  }

  // The start/finish line sits on the bottom straight, at the sample nearest (745, 632).
  let startIndex = 0;
  let best = Infinity;
  for (let i = 0; i < count; i += 1) {
    const d = (pts[i][0] - 745) ** 2 + (pts[i][1] - 632) ** 2;
    if (d < best) { best = d; startIndex = i; }
  }

  // Curvature ahead of a sample: the turn of the tangent over the next ~90 px.
  function curvatureAhead(index, aheadPx) {
    const ahead = Math.max(1, Math.round(aheadPx / spacing));
    let turn = angle[(index + ahead) % count] - angle[index];
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    return Math.abs(turn);
  }

  return {
    pts, count, dist, length, spacing, angle, startIndex,
    halfWidth: TRACK_HALF,
    startPoint: pts[startIndex],
    startAngle: angle[startIndex],
    curvatureAhead,
    /** Index of the centreline sample nearest (x, y), searching near a hint index. */
    nearest(x, y, hint) {
      // A local search around the hint is fast and stable while a car moves along the track;
      // fall back to a full scan when the hint is stale (a reset, or a long off-track wander).
      let bi = hint;
      let bd = Infinity;
      const window = 40;
      for (let k = -window; k <= window; k += 1) {
        const i = (hint + k + count) % count;
        const dx = pts[i][0] - x;
        const dy = pts[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; bi = i; }
      }
      if (bd < 120 * 120) return { index: bi, dist: Math.sqrt(bd) };
      for (let i = 0; i < count; i += 1) {
        const dx = pts[i][0] - x;
        const dy = pts[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; bi = i; }
      }
      return { index: bi, dist: Math.sqrt(bd) };
    },
    /** Distance along the track of a sample index, measured from the start line. */
    progressOf(index) {
      const d = dist[index] - dist[startIndex];
      return d < 0 ? d + length : d;
    },
  };
}
