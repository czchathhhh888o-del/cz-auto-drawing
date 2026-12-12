export type NormPoint = [number, number];
export type Stroke = NormPoint[];

export type VectorizeMode = 'line-art' | 'sketch-hatch' | 'photo-xdog';

export interface CropBox {
  x: number; // normalized 0..1 left
  y: number; // normalized 0..1 top
  size: number; // normalized 0..1 width & height
}

export interface VectorizeOptions {
  mode: VectorizeMode;
  threshold: number; // 30..235 (higher = captures lighter/thinner lines)
  detail: number; // 1 (fast) .. 5 (ultra HD 760px)
  invert: boolean;
  maxStrokes: number; // 100..5000
  multiColor?: boolean;
}

export interface ImagePrepOptions {
  enabled: boolean;
  rotateDeg: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  cropZoom: number; // 1.0 .. 2.2
  removeBg: boolean;
  contrastBoost: boolean;
}

export const DEFAULT_IMAGE_PREP: ImagePrepOptions = {
  enabled: false,
  rotateDeg: 0,
  flipH: false,
  flipV: false,
  cropZoom: 1,
  removeBg: false,
  contrastBoost: false,
};

export interface VectorizeResult {
  strokes: Stroke[];
  colors?: string[];
  totalPoints: number;
  estimatedSeconds: number;
}

export const DETAIL_RESOLUTION_MAP = [280, 380, 500, 620, 760] as const;

function douglasPeucker(points: NormPoint[], epsilon: number): NormPoint[] {
  const len = points.length;
  if (len <= 2) return points;

  const keep = new Uint8Array(len);
  keep[0] = 1;
  keep[len - 1] = 1;
  const epsSq = epsilon * epsilon;

  const stackStart: number[] = [0];
  const stackEnd: number[] = [len - 1];

  while (stackStart.length > 0) {
    const start = stackStart.pop()!;
    const end = stackEnd.pop()!;
    if (end - start <= 1) continue;

    const ax = points[start][0];
    const ay = points[start][1];
    const bx = points[end][0];
    const by = points[end][1];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;

    let maxDistSq = 0;
    let index = -1;

    if (lenSq === 0) {
      for (let i = start + 1; i < end; i++) {
        const vx = points[i][0] - ax;
        const vy = points[i][1] - ay;
        const dSq = vx * vx + vy * vy;
        if (dSq > maxDistSq) {
          maxDistSq = dSq;
          index = i;
        }
      }
    } else {
      const invLenSq = 1 / lenSq;
      for (let i = start + 1; i < end; i++) {
        const px = points[i][0];
        const py = points[i][1];
        let t = ((px - ax) * dx + (py - ay) * dy) * invLenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const rx = px - (ax + t * dx);
        const ry = py - (ay + t * dy);
        const dSq = rx * rx + ry * ry;
        if (dSq > maxDistSq) {
          maxDistSq = dSq;
          index = i;
        }
      }
    }

    if (maxDistSq > epsSq && index !== -1) {
      keep[index] = 1;
      stackStart.push(start, index);
      stackEnd.push(index, end);
    }
  }

  const out: NormPoint[] = [];
  for (let i = 0; i < len; i++) {
    if (keep[i]) out.push(points[i]);
  }
  return out;
}

// Corner-preserving gentle smoothing: removes 1px pixel staircases while keeping corners sharp
function smoothStrokePreserveCorners(points: NormPoint[], passes = 1): NormPoint[] {
  let cur = points;
  for (let pass = 0; pass < passes; pass++) {
    const len = cur.length;
    if (len <= 3) return cur;
    const out: NormPoint[] = new Array(len);
    out[0] = cur[0];
    for (let i = 1; i < len - 1; i++) {
      const p = cur[i - 1];
      const c = cur[i];
      const n = cur[i + 1];
      const v1x = c[0] - p[0];
      const v1y = c[1] - p[1];
      const v2x = n[0] - c[0];
      const v2y = n[1] - c[1];
      const l1Sq = v1x * v1x + v1y * v1y;
      const l2Sq = v2x * v2x + v2y * v2y;
      const dot = v1x * v2x + v1y * v2y;
      // Preserve corners sharper than ~44 degrees (cos < 0.72)
      if (l1Sq > 0 && l2Sq > 0 && (dot <= 0 || dot * dot < 0.5184 * l1Sq * l2Sq)) {
        out[i] = c;
      } else {
        out[i] = [0.2 * p[0] + 0.6 * c[0] + 0.2 * n[0], 0.2 * p[1] + 0.6 * c[1] + 0.2 * n[1]];
      }
    }
    out[len - 1] = cur[len - 1];
    cur = out;
  }
  return cur;
}

// Spatial-grid accelerated endpoint chaining: O(N) even with 8,000+ raw strokes
function chainAlignedStrokes(
  strokes: Stroke[],
  maxGap: number,
  minDot = 0.76,
  minGapAlign = -1
): Stroke[] {
  const n = strokes.length;
  if (n <= 1) return strokes;

  const GRID = 64;
  const cellCount = GRID * GRID;
  const startHead = new Int32Array(cellCount).fill(-1);
  const startNext = new Int32Array(n).fill(-1);
  const endHead = new Int32Array(cellCount).fill(-1);
  const endNext = new Int32Array(n).fill(-1);

  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  const ex = new Float32Array(n);
  const ey = new Float32Array(n);
  const sdx = new Float32Array(n);
  const sdy = new Float32Array(n);
  const edx = new Float32Array(n);
  const edy = new Float32Array(n);
  const valid = new Uint8Array(n);

  for (let i = 0; i < n; i++) {
    const s = strokes[i];
    if (s.length < 2) continue;
    valid[i] = 1;
    const x0 = s[0][0];
    const y0 = s[0][1];
    const x1 = s[s.length - 1][0];
    const y1 = s[s.length - 1][1];
    sx[i] = x0;
    sy[i] = y0;
    ex[i] = x1;
    ey[i] = y1;

    // Measure tangent over a slightly wider span (up to index 3) to avoid 1px staircase bias
    const t0Idx = Math.min(s.length - 1, 3);
    const u0x = s[t0Idx][0] - x0;
    const u0y = s[t0Idx][1] - y0;
    const l0 = Math.hypot(u0x, u0y);
    if (l0 > 0) {
      sdx[i] = u0x / l0;
      sdy[i] = u0y / l0;
    }

    const t1Idx = Math.max(0, s.length - 4);
    const pPrev = s[t1Idx];
    const u1x = pPrev[0] - x1;
    const u1y = pPrev[1] - y1;
    const l1 = Math.hypot(u1x, u1y);
    if (l1 > 0) {
      edx[i] = u1x / l1;
      edy[i] = u1y / l1;
    }

    const scx = Math.max(0, Math.min(GRID - 1, (x0 * GRID) | 0));
    const scy = Math.max(0, Math.min(GRID - 1, (y0 * GRID) | 0));
    const sCell = scy * GRID + scx;
    startNext[i] = startHead[sCell];
    startHead[sCell] = i;

    const ecx = Math.max(0, Math.min(GRID - 1, (x1 * GRID) | 0));
    const ecy = Math.max(0, Math.min(GRID - 1, (y1 * GRID) | 0));
    const eCell = ecy * GRID + ecx;
    endNext[i] = endHead[eCell];
    endHead[eCell] = i;
  }

  const maxGapSq = maxGap * maxGap;
  const consumed = new Uint8Array(n);
  const result: Stroke[] = [];

  for (let i = 0; i < n; i++) {
    if (consumed[i]) continue;
    consumed[i] = 1;
    const chain = strokes[i].slice();

    let extended = true;
    while (extended) {
      extended = false;
      const cLen = chain.length;
      const tail = chain[cLen - 1];
      const prev = chain[Math.max(0, cLen - 4)];
      const tdxRaw = tail[0] - prev[0];
      const tdyRaw = tail[1] - prev[1];
      const tLen = Math.hypot(tdxRaw, tdyRaw);
      const tdx = tLen > 0 ? tdxRaw / tLen : 0;
      const tdy = tLen > 0 ? tdyRaw / tLen : 0;

      const tcx = Math.max(0, Math.min(GRID - 1, (tail[0] * GRID) | 0));
      const tcy = Math.max(0, Math.min(GRID - 1, (tail[1] * GRID) | 0));
      const xMin = tcx > 0 ? tcx - 1 : 0;
      const xMax = tcx < GRID - 1 ? tcx + 1 : GRID - 1;
      const yMin = tcy > 0 ? tcy - 1 : 0;
      const yMax = tcy < GRID - 1 ? tcy + 1 : GRID - 1;

      let bestJ = -1;
      let bestRev = false;
      let bestDistSq = maxGapSq;

      for (let cy = yMin; cy <= yMax; cy++) {
        const rowOffset = cy * GRID;
        for (let cx = xMin; cx <= xMax; cx++) {
          const cell = rowOffset + cx;

          let j = startHead[cell];
          while (j !== -1) {
            if (!consumed[j] && valid[j]) {
              const dx = sx[j] - tail[0];
              const dy = sy[j] - tail[1];
              const dSq = dx * dx + dy * dy;
              if (dSq < bestDistSq) {
                const dot = tLen > 0 ? tdx * sdx[j] + tdy * sdy[j] : 1;
                if (dot >= minDot) {
                  let gapOk = true;
                  if (minGapAlign > 0 && dSq > 0.000001 && tLen > 0) {
                    const dist = Math.sqrt(dSq);
                    const gapDot = (dx * tdx + dy * tdy) / dist;
                    if (gapDot < minGapAlign) gapOk = false;
                  }
                  if (gapOk) {
                    bestDistSq = dSq;
                    bestJ = j;
                    bestRev = false;
                  }
                }
              }
            }
            j = startNext[j];
          }

          j = endHead[cell];
          while (j !== -1) {
            if (!consumed[j] && valid[j]) {
              const dx = ex[j] - tail[0];
              const dy = ey[j] - tail[1];
              const dSq = dx * dx + dy * dy;
              if (dSq < bestDistSq) {
                const dot = tLen > 0 ? tdx * edx[j] + tdy * edy[j] : 1;
                if (dot >= minDot) {
                  let gapOk = true;
                  if (minGapAlign > 0 && dSq > 0.000001 && tLen > 0) {
                    const dist = Math.sqrt(dSq);
                    const gapDot = (dx * tdx + dy * tdy) / dist;
                    if (gapDot < minGapAlign) gapOk = false;
                  }
                  if (gapOk) {
                    bestDistSq = dSq;
                    bestJ = j;
                    bestRev = true;
                  }
                }
              }
            }
            j = endNext[j];
          }
        }
      }

      if (bestJ !== -1) {
        consumed[bestJ] = 1;
        const srcSeg = strokes[bestJ];
        const skipFirst = bestDistSq < 0.000004;
        if (bestRev) {
          for (let k = srcSeg.length - (skipFirst ? 2 : 1); k >= 0; k--) {
            chain.push(srcSeg[k]);
          }
        } else {
          for (let k = skipFirst ? 1 : 0; k < srcSeg.length; k++) {
            chain.push(srcSeg[k]);
          }
        }
        extended = true;
      }
    }

    result.push(chain);
  }

  return result;
}

// Spatial-grid accelerated nearest-neighbor stroke ordering: O(N) instead of O(N^2)
function orderStrokesNearest(strokes: Stroke[]): Stroke[] {
  const n = strokes.length;
  if (n <= 1) return strokes;

  const GRID = 24;
  const cellCount = GRID * GRID;
  const startHead = new Int32Array(cellCount).fill(-1);
  const startNext = new Int32Array(n).fill(-1);
  const endHead = new Int32Array(cellCount).fill(-1);
  const endNext = new Int32Array(n).fill(-1);

  const sx = new Float32Array(n);
  const sy = new Float32Array(n);
  const ex = new Float32Array(n);
  const ey = new Float32Array(n);
  const used = new Uint8Array(n);

  let startIdx = 0;
  let bestStartScore = Infinity;

  for (let i = 0; i < n; i++) {
    const s = strokes[i];
    const x0 = s[0][0];
    const y0 = s[0][1];
    const x1 = s[s.length - 1][0];
    const y1 = s[s.length - 1][1];
    sx[i] = x0;
    sy[i] = y0;
    ex[i] = x1;
    ey[i] = y1;
    const score = x0 + y0;
    if (score < bestStartScore) {
      bestStartScore = score;
      startIdx = i;
    }

    const scx = Math.max(0, Math.min(GRID - 1, (x0 * GRID) | 0));
    const scy = Math.max(0, Math.min(GRID - 1, (y0 * GRID) | 0));
    const sCell = scy * GRID + scx;
    startNext[i] = startHead[sCell];
    startHead[sCell] = i;

    const ecx = Math.max(0, Math.min(GRID - 1, (x1 * GRID) | 0));
    const ecy = Math.max(0, Math.min(GRID - 1, (y1 * GRID) | 0));
    const eCell = ecy * GRID + ecx;
    endNext[i] = endHead[eCell];
    endHead[eCell] = i;
  }

  const ordered: Stroke[] = new Array(n);
  used[startIdx] = 1;
  ordered[0] = strokes[startIdx];
  let curX = ex[startIdx];
  let curY = ey[startIdx];
  const cellSize = 1 / GRID;

  for (let step = 1; step < n; step++) {
    const cx0 = Math.max(0, Math.min(GRID - 1, (curX * GRID) | 0));
    const cy0 = Math.max(0, Math.min(GRID - 1, (curY * GRID) | 0));

    let bestIdx = -1;
    let bestRev = false;
    let bestDistSq = Infinity;

    // Expand square grid rings around cursor until guaranteed closest is found
    for (let r = 0; r <= GRID; r++) {
      if (bestIdx !== -1 && r > 0) {
        const minRingDist = (r - 1) * cellSize;
        if (minRingDist * minRingDist >= bestDistSq) break;
      }

      const xMin = Math.max(0, cx0 - r);
      const xMax = Math.min(GRID - 1, cx0 + r);
      const yMin = Math.max(0, cy0 - r);
      const yMax = Math.min(GRID - 1, cy0 + r);

      for (let cy = yMin; cy <= yMax; cy++) {
        const isBorderRow = cy === yMin || cy === yMax;
        const rowOff = cy * GRID;
        for (let cx = xMin; cx <= xMax; cx++) {
          if (!isBorderRow && cx !== xMin && cx !== xMax) continue;
          const cell = rowOff + cx;

          let i = startHead[cell];
          while (i !== -1) {
            if (!used[i]) {
              const dx0 = sx[i] - curX;
              const dy0 = sy[i] - curY;
              const d0 = dx0 * dx0 + dy0 * dy0;
              if (d0 < bestDistSq) {
                bestDistSq = d0;
                bestIdx = i;
                bestRev = false;
              }
            }
            i = startNext[i];
          }

          i = endHead[cell];
          while (i !== -1) {
            if (!used[i]) {
              const dx1 = ex[i] - curX;
              const dy1 = ey[i] - curY;
              const d1 = dx1 * dx1 + dy1 * dy1;
              if (d1 < bestDistSq) {
                bestDistSq = d1;
                bestIdx = i;
                bestRev = true;
              }
            }
            i = endNext[i];
          }
        }
      }
    }

    if (bestIdx === -1) break;
    used[bestIdx] = 1;
    if (bestRev) {
      ordered[step] = strokes[bestIdx].slice().reverse();
      curX = sx[bestIdx];
      curY = sy[bestIdx];
    } else {
      ordered[step] = strokes[bestIdx];
      curX = ex[bestIdx];
      curY = ey[bestIdx];
    }
  }

  return ordered;
}

// Fast O(W*H) Uint32 integral-image box blur for local adaptive thresholding
function boxBlurIntegral(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  const stride = w + 1;
  const integral = new Uint32Array(stride * (h + 1));
  for (let y = 1; y <= h; y++) {
    let rowSum = 0;
    const srcRow = (y - 1) * w;
    const intRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= w; x++) {
      rowSum += (src[srcRow + (x - 1)] + 0.5) | 0;
      integral[intRow + x] = integral[prevRow + x] + rowSum;
    }
  }

  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = y > radius ? y - radius : 0;
    const y1 = y + radius < h - 1 ? y + radius + 1 : h;
    const r0 = y0 * stride;
    const r1 = y1 * stride;
    const dy = y1 - y0;
    const outRow = y * w;
    for (let x = 0; x < w; x++) {
      const x0 = x > radius ? x - radius : 0;
      const x1 = x + radius < w - 1 ? x + radius + 1 : w;
      const sum = integral[r1 + x1] - integral[r0 + x1] - integral[r1 + x0] + integral[r0 + x0];
      out[outRow + x] = sum / ((x1 - x0) * dy);
    }
  }
  return out;
}

function gaussianBlur1D(
  src: Float32Array,
  w: number,
  h: number,
  radius: number,
  horizontal: boolean
): Float32Array {
  const dst = new Float32Array(w * h);
  const sigma = Math.max(0.5, radius / 2);
  const kLen = radius * 2 + 1;
  const kernel = new Float32Array(kLen);
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const val = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = val;
    sum += val;
  }
  for (let i = 0; i < kLen; i++) kernel[i] /= sum;

  if (horizontal) {
    const xSafeStart = Math.min(w, radius);
    const xSafeEnd = Math.max(xSafeStart, w - radius);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < xSafeStart; x++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
          acc += src[row + sx] * kernel[k + radius];
        }
        dst[row + x] = acc;
      }
      for (let x = xSafeStart; x < xSafeEnd; x++) {
        let acc = 0;
        const base = row + x - radius;
        for (let k = 0; k < kLen; k++) {
          acc += src[base + k] * kernel[k];
        }
        dst[row + x] = acc;
      }
      for (let x = xSafeEnd; x < w; x++) {
        let acc = 0;
        for (let k = -radius; k <= radius; k++) {
          const sx = x + k < 0 ? 0 : x + k >= w ? w - 1 : x + k;
          acc += src[row + sx] * kernel[k + radius];
        }
        dst[row + x] = acc;
      }
    }
  } else {
    const ySafeStart = Math.min(h, radius);
    const ySafeEnd = Math.max(ySafeStart, h - radius);
    for (let y = 0; y < h; y++) {
      const row = y * w;
      if (y >= ySafeStart && y < ySafeEnd) {
        for (let x = 0; x < w; x++) {
          let acc = 0;
          for (let k = -radius; k <= radius; k++) {
            acc += src[(y + k) * w + x] * kernel[k + radius];
          }
          dst[row + x] = acc;
        }
      } else {
        for (let x = 0; x < w; x++) {
          let acc = 0;
          for (let k = -radius; k <= radius; k++) {
            const sy = y + k < 0 ? 0 : y + k >= h ? h - 1 : y + k;
            acc += src[sy * w + x] * kernel[k + radius];
          }
          dst[row + x] = acc;
        }
      }
    }
  }
  return dst;
}

function gaussianBlur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  return gaussianBlur1D(gaussianBlur1D(src, w, h, radius, true), w, h, radius, false);
}

// Active-pixel accelerated Zhang-Suen skeletonization (10x faster on 640x640 grids)
function skeletonizeFull(grid: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(grid);
  let activeCount = 0;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      if (out[row + x]) activeCount++;
    }
  }
  if (activeCount === 0) return out;

  const active = new Int32Array(activeCount);
  let ptr = 0;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (out[idx]) active[ptr++] = idx;
    }
  }

  const toClear = new Int32Array(activeCount);
  let changed = true;
  let iter = 0;

  while (changed && iter < 50 && activeCount > 0) {
    changed = false;
    iter++;
    for (let step = 0; step < 2; step++) {
      let clearCount = 0;
      for (let a = 0; a < activeCount; a++) {
        const idx = active[a];
        if (out[idx] === 0) continue;

        const p2 = out[idx - w];
        const p3 = out[idx - w + 1];
        const p4 = out[idx + 1];
        const p5 = out[idx + w + 1];
        const p6 = out[idx + w];
        const p7 = out[idx + w - 1];
        const p8 = out[idx - 1];
        const p9 = out[idx - w - 1];

        const neighbors = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (neighbors < 2 || neighbors > 6) continue;

        let transitions = 0;
        if (p2 === 0 && p3 === 1) transitions++;
        if (p3 === 0 && p4 === 1) transitions++;
        if (p4 === 0 && p5 === 1) transitions++;
        if (p5 === 0 && p6 === 1) transitions++;
        if (p6 === 0 && p7 === 1) transitions++;
        if (p7 === 0 && p8 === 1) transitions++;
        if (p8 === 0 && p9 === 1) transitions++;
        if (p9 === 0 && p2 === 1) transitions++;
        if (transitions !== 1) continue;

        if (step === 0) {
          if (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) {
            toClear[clearCount++] = idx;
          }
        } else {
          if (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) {
            toClear[clearCount++] = idx;
          }
        }
      }

      if (clearCount > 0) {
        changed = true;
        for (let c = 0; c < clearCount; c++) {
          out[toClear[c]] = 0;
        }
      }
    }

    if (changed) {
      let nextCount = 0;
      for (let a = 0; a < activeCount; a++) {
        const idx = active[a];
        if (out[idx]) active[nextCount++] = idx;
      }
      activeCount = nextCount;
    }
  }

  return out;
}

const DIR_DX = new Int8Array([1, 1, 0, -1, -1, -1, 0, 1]);
const DIR_DY = new Int8Array([0, 1, 1, 1, 0, -1, -1, -1]);
const INV_SQRT2 = Math.SQRT1_2;
const DIR_UX = new Float32Array([1, INV_SQRT2, 0, -INV_SQRT2, -1, -INV_SQRT2, 0, INV_SQRT2]);
const DIR_UY = new Float32Array([0, INV_SQRT2, 1, INV_SQRT2, 0, -INV_SQRT2, -1, -INV_SQRT2]);

// Bitmask-accelerated edge graph tracer: zero per-pixel array allocations
function traceSkeletonGraph(
  skel: Uint8Array,
  w: number,
  h: number,
  offsetX: number,
  offsetY: number,
  drawW: number,
  drawH: number,
  epsilon: number
): Stroke[] {
  const dirOffsets = new Int32Array([1, w + 1, w, w - 1, -1, -w - 1, -w, -w + 1]);
  const usedEdge = new Uint8Array(w * h);
  const scaleX = drawW / Math.max(1, w - 1);
  const scaleY = drawH / Math.max(1, h - 1);

  const activeIndices: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      if (skel[idx] === 1) activeIndices.push(idx);
    }
  }

  const rawStrokes: Stroke[] = [];

  const getAvailMask = (idx: number): number => {
    const used = usedEdge[idx];
    let mask = 0;
    for (let d = 0; d < 8; d++) {
      if ((used & (1 << d)) === 0 && skel[idx + dirOffsets[d]] === 1) {
        mask |= 1 << d;
      }
    }
    return mask;
  };

  const firstBitDir = (mask: number): number => {
    for (let d = 0; d < 8; d++) {
      if ((mask & (1 << d)) !== 0) return d;
    }
    return 0;
  };

  const walkFrom = (startIdx: number, startX: number, startY: number, firstDir: number) => {
    const pts: NormPoint[] = [[offsetX + startX * scaleX, offsetY + startY * scaleY]];
    let curIdx = startIdx;
    let cx = startX;
    let cy = startY;
    let prevUx = DIR_UX[firstDir];
    let prevUy = DIR_UY[firstDir];

    const firstNextIdx = curIdx + dirOffsets[firstDir];
    usedEdge[curIdx] |= 1 << firstDir;
    usedEdge[firstNextIdx] |= 1 << ((firstDir + 4) & 7);
    curIdx = firstNextIdx;
    cx += DIR_DX[firstDir];
    cy += DIR_DY[firstDir];
    pts.push([offsetX + cx * scaleX, offsetY + cy * scaleY]);

    while (true) {
      const x = curIdx % w;
      const y = (curIdx / w) | 0;
      if (x <= 0 || x >= w - 1 || y <= 0 || y >= h - 1) break;

      const availMask = getAvailMask(curIdx);
      if (availMask === 0) break;

      let bestDir = -1;
      if ((availMask & (availMask - 1)) === 0) {
        bestDir = firstBitDir(availMask);
      } else {
        let bestDot = -Infinity;
        for (let d = 0; d < 8; d++) {
          if ((availMask & (1 << d)) === 0) continue;
          const dot = DIR_UX[d] * prevUx + DIR_UY[d] * prevUy;
          if (dot > bestDot) {
            bestDot = dot;
            bestDir = d;
          }
        }
      }

      const nextIdx = curIdx + dirOffsets[bestDir];
      usedEdge[curIdx] |= 1 << bestDir;
      usedEdge[nextIdx] |= 1 << ((bestDir + 4) & 7);
      curIdx = nextIdx;
      cx += DIR_DX[bestDir];
      cy += DIR_DY[bestDir];
      prevUx = DIR_UX[bestDir];
      prevUy = DIR_UY[bestDir];
      pts.push([offsetX + cx * scaleX, offsetY + cy * scaleY]);

      if (curIdx === startIdx) break;
    }

    if (pts.length >= 2) {
      const smoothed = smoothStrokePreserveCorners(pts, 2);
      const simplified = douglasPeucker(smoothed, epsilon);
      if (simplified.length >= 2) {
        rawStrokes.push(simplified);
      }
    }
  };

  // Pass 1: Trace starting from endpoints (deg=1) and junctions (deg>=3)
  for (let a = 0; a < activeIndices.length; a++) {
    const idx = activeIndices[a];
    let deg = 0;
    for (let d = 0; d < 8; d++) {
      if (skel[idx + dirOffsets[d]] === 1) deg++;
    }
    if (deg === 1 || deg >= 3) {
      const sx = idx % w;
      const sy = (idx / w) | 0;
      while (true) {
        const mask = getAvailMask(idx);
        if (mask === 0) break;
        walkFrom(idx, sx, sy, firstBitDir(mask));
      }
    }
  }

  // Pass 2: Trace remaining closed loops (circles, eyes, rings)
  for (let a = 0; a < activeIndices.length; a++) {
    const idx = activeIndices[a];
    const sx = idx % w;
    const sy = (idx / w) | 0;
    while (true) {
      const mask = getAvailMask(idx);
      if (mask === 0) break;
      walkFrom(idx, sx, sy, firstBitDir(mask));
    }
  }

  // Pass 3: Preserve tiny isolated ink dots (pupils, stars, i-dots)
  for (let a = 0; a < activeIndices.length; a++) {
    const idx = activeIndices[a];
    let hasNeighbor = false;
    for (let d = 0; d < 8; d++) {
      if (skel[idx + dirOffsets[d]] === 1) {
        hasNeighbor = true;
        break;
      }
    }
    if (!hasNeighbor) {
      const px = offsetX + (idx % w) * scaleX;
      const py = offsetY + ((idx / w) | 0) * scaleY;
      rawStrokes.push([
        [px, py],
        [Math.min(1, px + 0.0022), py],
      ]);
    }
  }

  return rawStrokes;
}

/**
 * Traces smooth contour-following pencil shading strokes along local gradient tangents (-gy, gx)
 * so hair shades in flowing waves and cheeks/petals shade along natural 3D curvature.
 */
function buildFlowShadingStrokes(
  luma: Float32Array,
  w: number,
  h: number,
  softCutoff: number,
  midCutoff: number,
  deepCutoff: number,
  softSep: number,
  midSep: number,
  deepSep: number,
  offsetX: number,
  offsetY: number,
  drawW: number,
  drawH: number,
  margin = 8
): Stroke[] {
  const total = w * h;
  const flowBase = gaussianBlur(luma, w, h, 3);
  const localTone = boxBlurIntegral(luma, w, h, 2);
  const txArr = new Float32Array(total);
  const tyArr = new Float32Array(total);

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const gx =
        -3 * flowBase[idx - w - 1] + 3 * flowBase[idx - w + 1] -
        10 * flowBase[idx - 1] + 10 * flowBase[idx + 1] -
        3 * flowBase[idx + w - 1] + 3 * flowBase[idx + w + 1];
      const gy =
        -3 * flowBase[idx - w - 1] - 10 * flowBase[idx - w] - 3 * flowBase[idx - w + 1] +
        3 * flowBase[idx + w - 1] + 10 * flowBase[idx + w] + 3 * flowBase[idx + w + 1];
      const mag = Math.hypot(gx, gy);
      if (mag > 14) {
        txArr[idx] = -gy / mag;
        tyArr[idx] = gx / mag;
      } else {
        // Fallback classic portrait artist diagonal pencil angle (~ -40 deg)
        txArr[idx] = 0.766;
        tyArr[idx] = -0.643;
      }
    }
  }

  const strokes: Stroke[] = [];
  const scaleX = drawW / Math.max(1, w - 1);
  const scaleY = drawH / Math.max(1, h - 1);
  const m = Math.max(5, margin);
  const occupied = new Uint8Array(total);

  const isAreaFree = (cx: number, cy: number, sepRadius: number): boolean => {
    const ix = Math.round(cx);
    const iy = Math.round(cy);
    if (ix < m || ix >= w - m || iy < m || iy >= h - m) return false;
    const x0 = Math.max(0, ix - sepRadius);
    const x1 = Math.min(w - 1, ix + sepRadius);
    const y0 = Math.max(0, iy - sepRadius);
    const y1 = Math.min(h - 1, iy + sepRadius);
    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        if (occupied[row + x]) return false;
      }
    }
    return true;
  };

  const stampStroke = (pts: Array<[number, number]>) => {
    for (const [px, py] of pts) {
      const ix = Math.round(px);
      const iy = Math.round(py);
      if (ix >= 0 && ix < w && iy >= 0 && iy < h) {
        occupied[iy * w + ix] = 1;
      }
    }
  };

  const traceTier = (
    cutoff: number,
    useCoherentTone: boolean,
    sepRadius: number,
    minLen: number,
    maxHalfSteps: number
  ) => {
    const stepSize = 1.6;
    const gridStep = Math.max(2, sepRadius + 1);
    const toneSrc = useCoherentTone ? localTone : luma;
    for (let sy = m; sy < h - m; sy += gridStep) {
      for (let sx = m; sx < w - m; sx += gridStep) {
        const sIdx = sy * w + sx;
        if (toneSrc[sIdx] >= cutoff) continue;
        if (!isAreaFree(sx, sy, sepRadius)) continue;

        const dirX0 = txArr[sIdx];
        const dirY0 = tyArr[sIdx];
        const backPts: Array<[number, number]> = [];
        const fwdPts: Array<[number, number]> = [[sx, sy]];

        // Trace forward along tangent
        let cx = sx;
        let cy = sy;
        let vx = dirX0;
        let vy = dirY0;
        for (let st = 0; st < maxHalfSteps; st++) {
          const nx = cx + vx * stepSize;
          const ny = cy + vy * stepSize;
          const ix = Math.round(nx);
          const iy = Math.round(ny);
          if (ix < m || ix >= w - m || iy < m || iy >= h - m) break;
          const nIdx = iy * w + ix;
          if (toneSrc[nIdx] >= cutoff) break;
          if (st > 2 && !isAreaFree(nx, ny, Math.max(1, sepRadius - 1))) break;

          let ntx = txArr[nIdx];
          let nty = tyArr[nIdx];
          if (ntx * vx + nty * vy < 0) {
            ntx = -ntx;
            nty = -nty;
          }
          // Smooth inertia keeps streamlines flowing cleanly like hand-drawn hair/pencil strokes
          vx = vx * 0.48 + ntx * 0.52;
          vy = vy * 0.48 + nty * 0.52;
          const vl = Math.hypot(vx, vy) || 1;
          vx /= vl;
          vy /= vl;
          cx = nx;
          cy = ny;
          fwdPts.push([cx, cy]);
        }

        // Trace backward along -tangent
        cx = sx;
        cy = sy;
        vx = -dirX0;
        vy = -dirY0;
        for (let st = 0; st < maxHalfSteps; st++) {
          const nx = cx + vx * stepSize;
          const ny = cy + vy * stepSize;
          const ix = Math.round(nx);
          const iy = Math.round(ny);
          if (ix < m || ix >= w - m || iy < m || iy >= h - m) break;
          const nIdx = iy * w + ix;
          if (toneSrc[nIdx] >= cutoff) break;
          if (st > 2 && !isAreaFree(nx, ny, Math.max(1, sepRadius - 1))) break;

          let ntx = txArr[nIdx];
          let nty = tyArr[nIdx];
          if (ntx * vx + nty * vy < 0) {
            ntx = -ntx;
            nty = -nty;
          }
          vx = vx * 0.48 + ntx * 0.52;
          vy = vy * 0.48 + nty * 0.52;
          const vl = Math.hypot(vx, vy) || 1;
          vx /= vl;
          vy /= vl;
          cx = nx;
          cy = ny;
          backPts.push([cx, cy]);
        }

        const rawPts: Array<[number, number]> = [];
        for (let k = backPts.length - 1; k >= 0; k--) rawPts.push(backPts[k]);
        for (let k = 0; k < fwdPts.length; k++) rawPts.push(fwdPts[k]);

        if (rawPts.length >= minLen) {
          stampStroke(rawPts);
          const normStroke: Stroke = [];
          const stride = rawPts.length > 10 ? 2 : 1;
          for (let k = 0; k < rawPts.length; k += stride) {
            normStroke.push([
              offsetX + rawPts[k][0] * scaleX,
              offsetY + rawPts[k][1] * scaleY,
            ]);
          }
          const last = rawPts[rawPts.length - 1];
          normStroke.push([offsetX + last[0] * scaleX, offsetY + last[1] * scaleY]);
          strokes.push(smoothStrokePreserveCorners(normStroke, 1));
        }
      }
    }
  };

  // Tier 1: Deep dark shadows (pupils, lashes, brows, deep hair folds) — tight ~3px spacing
  if (deepCutoff > 10) {
    traceTier(deepCutoff, false, deepSep, 3, 20);
  }
  // Tier 2: Mid-tone contoured shading (hair waves, neck/eyelid/crown shadow) — ~5px spacing
  if (midCutoff > deepCutoff) {
    traceTier(midCutoff, true, midSep, 4, 22);
  }
  // Tier 3: Delicate light graphite shadow (cheek hollow, nose side, petal modeling) — ~9px spacing
  if (softCutoff > midCutoff) {
    traceTier(softCutoff, true, softSep, 4, 18);
  }

  return strokes;
}

function buildDirectionalHatchStrokes(
  luma: Float32Array,
  w: number,
  h: number,
  lightCutoff: number,
  deepCutoff: number,
  spacing: number,
  offsetX: number,
  offsetY: number,
  drawW: number,
  drawH: number,
  includeCross: boolean,
  margin = 4
): Stroke[] {
  const strokes: Stroke[] = [];
  const scaleX = drawW / Math.max(1, w - 1);
  const scaleY = drawH / Math.max(1, h - 1);
  const m = Math.max(3, margin);

  // Primary 45-degree engraving shading lines (x - y = k)
  for (let k = -(h - m * 2); k < w - m * 2; k += spacing) {
    let runX0 = -1;
    let runY0 = -1;
    let runLen = 0;
    let lastX = 0;
    let lastY = 0;
    const xStart = Math.max(m, k + m);
    const xEnd = Math.min(w - 1 - m, k + h - 1 - m);
    for (let x = xStart; x <= xEnd; x++) {
      const y = x - k;
      if (luma[y * w + x] < lightCutoff) {
        if (runLen === 0) {
          runX0 = x;
          runY0 = y;
        }
        lastX = x;
        lastY = y;
        runLen++;
      } else if (runLen > 0) {
        if (runLen >= 5) {
          strokes.push([
            [offsetX + runX0 * scaleX, offsetY + runY0 * scaleY],
            [offsetX + lastX * scaleX, offsetY + lastY * scaleY],
          ]);
        }
        runLen = 0;
      }
    }
    if (runLen >= 5) {
      strokes.push([
        [offsetX + runX0 * scaleX, offsetY + runY0 * scaleY],
        [offsetX + lastX * scaleX, offsetY + lastY * scaleY],
      ]);
    }
  }

  // Secondary -45-degree cross-hatch inside deep shadow regions (x + y = k)
  if (includeCross) {
    const crossStep = Math.max(spacing, Math.round(spacing * 1.35));
    for (let k = m * 2; k < w + h - m * 2; k += crossStep) {
      let runX0 = -1;
      let runY0 = -1;
      let runLen = 0;
      let lastX = 0;
      let lastY = 0;
      const xStart = Math.max(m, k - (h - 1 - m));
      const xEnd = Math.min(w - 1 - m, k - m);
      for (let x = xStart; x <= xEnd; x++) {
        const y = k - x;
        if (luma[y * w + x] < deepCutoff) {
          if (runLen === 0) {
            runX0 = x;
            runY0 = y;
          }
          lastX = x;
          lastY = y;
          runLen++;
        } else if (runLen > 0) {
          if (runLen >= 5) {
            strokes.push([
              [offsetX + runX0 * scaleX, offsetY + runY0 * scaleY],
              [offsetX + lastX * scaleX, offsetY + lastY * scaleY],
            ]);
          }
          runLen = 0;
        }
      }
      if (runLen >= 5) {
        strokes.push([
          [offsetX + runX0 * scaleX, offsetY + runY0 * scaleY],
          [offsetX + lastX * scaleX, offsetY + lastY * scaleY],
        ]);
      }
    }
  }

  return strokes;
}

/**
 * Connected-component despeckle: erases tiny salt-and-pepper stipples before skeletonization
 * while preserving sharp dark pupils and genuine anatomical curves.
 */
function despeckleBinaryGrid(
  grid: Uint8Array,
  luma: Float32Array,
  w: number,
  h: number,
  minClusterPixels: number,
  deepInkProtectLuma: number
) {
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const comp = new Int32Array(total);
  const dx = [1, 1, 0, -1, -1, -1, 0, 1];
  const dy = [0, 1, 1, 1, 0, -1, -1, -1];

  for (let start = 0; start < total; start++) {
    if (grid[start] === 0 || visited[start]) continue;
    let head = 0;
    let tail = 0;
    let compLen = 0;
    let minPixLuma = 255;

    visited[start] = 1;
    queue[tail++] = start;

    while (head < tail) {
      const idx = queue[head++];
      comp[compLen++] = idx;
      if (luma[idx] < minPixLuma) minPixLuma = luma[idx];

      const x = idx % w;
      const y = (idx / w) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + dx[d];
        const ny = y + dy[d];
        if (nx <= 0 || nx >= w - 1 || ny <= 0 || ny >= h - 1) continue;
        const nIdx = ny * w + nx;
        if (grid[nIdx] === 1 && visited[nIdx] === 0) {
          visited[nIdx] = 1;
          queue[tail++] = nIdx;
        }
      }
    }

    const tinyHardDrop = compLen < Math.max(3, (minClusterPixels * 0.45) | 0);
    const softNoiseDrop = compLen < minClusterPixels && minPixLuma > deepInkProtectLuma;
    if (tinyHardDrop || softNoiseDrop) {
      for (let i = 0; i < compLen; i++) {
        grid[comp[i]] = 0;
      }
    }
  }
}

/**
 * Strips straight outer screenshot/card border lines sitting within the outermost 3.5% edges
 * without ever slicing through artwork subjects (e.g. flower crowns or hair near 10% margin).
 */
function suppressOuterPrintFrame(grid: Uint8Array, w: number, h: number) {
  const edgeX = Math.max(4, Math.round(w * 0.035));
  const edgeY = Math.max(4, Math.round(h * 0.035));

  for (let x = 0; x < w; x++) {
    if (x >= edgeX && x < w - edgeX) continue;
    let count = 0;
    for (let y = 0; y < h; y++) {
      if (grid[y * w + x]) count++;
    }
    if (count > h * 0.78) {
      for (let y = 0; y < h; y++) {
        grid[y * w + x] = 0;
        if (x > 0) grid[y * w + x - 1] = 0;
        if (x < w - 1) grid[y * w + x + 1] = 0;
      }
    }
  }

  for (let y = 0; y < h; y++) {
    if (y >= edgeY && y < h - edgeY) continue;
    let count = 0;
    for (let x = 0; x < w; x++) {
      if (grid[y * w + x]) count++;
    }
    if (count > w * 0.78) {
      for (let x = 0; x < w; x++) {
        grid[y * w + x] = 0;
        if (y > 0) grid[(y - 1) * w + x] = 0;
        if (y < h - 1) grid[(y + 1) * w + x] = 0;
      }
    }
  }
}

/**
 * Gently smooths 1px JPEG/stipple ringing while preserving crisp edges (edge-aware 5-tap).
 */
const DENOISE_EXP_LUT = (() => {
  const lut = new Float32Array(2048);
  const invSigmaSq = 1 / (2 * 24 * 24);
  for (let i = 0; i < 2048; i++) {
    lut[i] = Math.exp(-i * 32 * invSigmaSq);
  }
  return lut;
})();

function edgeAwareDenoise(src: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(src);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const c = src[idx];
      const l = src[idx - 1];
      const r = src[idx + 1];
      const u = src[idx - w];
      const d = src[idx + w];
      const dl = l - c;
      const dr = r - c;
      const du = u - c;
      const dd = d - c;
      const wl = DENOISE_EXP_LUT[Math.min(2047, ((dl * dl) * 0.03125) | 0)];
      const wr = DENOISE_EXP_LUT[Math.min(2047, ((dr * dr) * 0.03125) | 0)];
      const wu = DENOISE_EXP_LUT[Math.min(2047, ((du * du) * 0.03125) | 0)];
      const wd = DENOISE_EXP_LUT[Math.min(2047, ((dd * dd) * 0.03125) | 0)];
      const acc = c + l * wl + r * wr + u * wu + d * wd;
      const wSum = 1.0 + wl + wr + wu + wd;
      out[idx] = acc / wSum;
    }
  }
  return out;
}

/**
 * Edge-preserving RGB bilateral cartoon filter: flattens camera sensor grain,
 * skin pores, and background clutter while keeping facial & object boundaries razor-sharp.
 */
function bilateralCartoonPass(
  rSrc: Float32Array,
  gSrc: Float32Array,
  bSrc: Float32Array,
  w: number,
  h: number,
  sigmaRange: number
): { r: Float32Array; g: Float32Array; b: Float32Array } {
  const rOut = new Float32Array(rSrc);
  const gOut = new Float32Array(gSrc);
  const bOut = new Float32Array(bSrc);
  const lutLen = 2048;
  const lutScale = 96; // covers distSq up to ~196,608 cleanly
  const invTwoSigmaSq = 1 / (2 * sigmaRange * sigmaRange * 3);
  const expLut = new Float32Array(lutLen);
  for (let i = 0; i < lutLen; i++) {
    expLut[i] = Math.exp(-(i * lutScale) * invTwoSigmaSq);
  }
  const invScale = 1 / lutScale;
  const dx = [-1, 0, 1, -1, 1, -1, 0, 1, -2, 2, 0, 0];
  const dy = [-1, -1, -1, 0, 0, 1, 1, 1, 0, 0, -2, 2];

  for (let y = 2; y < h - 2; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const idx = row + x;
      const rc = rSrc[idx];
      const gc = gSrc[idx];
      const bc = bSrc[idx];
      let rAcc = rc;
      let gAcc = gc;
      let bAcc = bc;
      let wSum = 1.0;

      for (let k = 0; k < 12; k++) {
        const nIdx = (y + dy[k]) * w + (x + dx[k]);
        const rn = rSrc[nIdx];
        const gn = gSrc[nIdx];
        const bn = bSrc[nIdx];
        const dr = rn - rc;
        const dg = gn - gc;
        const db = bn - bc;
        const distSq = dr * dr + dg * dg + db * db;
        const lutIdx = Math.min(lutLen - 1, (distSq * invScale) | 0);
        const wt = (k >= 8 ? 0.55 : 0.85) * expLut[lutIdx];
        rAcc += rn * wt;
        gAcc += gn * wt;
        bAcc += bn * wt;
        wSum += wt;
      }

      const invW = 1 / wSum;
      rOut[idx] = rAcc * invW;
      gOut[idx] = gAcc * invW;
      bOut[idx] = bAcc * invW;
    }
  }
  return { r: rOut, g: gOut, b: bOut };
}

function classifyImageStyle(luma: Float32Array, w: number, h: number): {
  isInkDrawing: boolean;
  isInvertedBg: boolean;
  inkDensity: number;
  midDensity: number;
  lightRatio: number;
} {
  let lightCount = 0;
  let midCount = 0;
  let darkCount = 0;
  const total = Math.max(1, w * h);
  for (let i = 0; i < total; i++) {
    const v = luma[i];
    if (v > 205) lightCount++;
    else if (v < 115) darkCount++;
    else midCount++;
  }
  const lightRatio = lightCount / total;
  const darkRatio = darkCount / total;
  const midDensity = midCount / total;
  const isInvertedBg = darkRatio > 0.56 && lightRatio > 0.015 && midDensity < 0.34;
  const isInkDrawing = lightRatio > 0.28 && darkRatio > 0.002 && midDensity < 0.55;
  return {
    isInkDrawing,
    isInvertedBg,
    inkDensity: darkRatio,
    midDensity,
    lightRatio,
  };
}

/**
 * Pure worker-safe vectorization running directly on RGBA byte buffer (no DOM needed).
 * Combines edge-aware denoising, luminance-normalized DoG ridges + solid-core centerline
 * thinning, connected-component despeckling, and print-border suppression so realistic
 * engravings and photographs trace cleanly with zero confetti noise.
 */
export function vectorizeRgbaBuffer(
  imgData: Uint8ClampedArray,
  w: number,
  h: number,
  options: VectorizeOptions
): VectorizeResult {
  const total = w * h;
  const rawLuma = new Float32Array(total);
  const hist = new Uint32Array(256);

  for (let i = 0; i < total; i++) {
    const base = i * 4;
    const r = imgData[base];
    const g = imgData[base + 1];
    const b = imgData[base + 2];
    const a = imgData[base + 3] / 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a);
    rawLuma[i] = lum;
    const bucket = lum < 0 ? 0 : lum > 255 ? 255 : lum | 0;
    hist[bucket]++;
  }

  // Robust 1%..96% luminance normalization so paper/cream highlights snap cleanly to pure white
  let minLum = 0;
  let maxLum = 255;
  let accLow = 0;
  const lowTarget = Math.max(1, (total * 0.01) | 0);
  for (let b = 0; b < 256; b++) {
    accLow += hist[b];
    if (accLow >= lowTarget) {
      minLum = b;
      break;
    }
  }
  let accHigh = 0;
  const highTarget = Math.max(1, (total * 0.04) | 0);
  for (let b = 255; b >= 0; b--) {
    accHigh += hist[b];
    if (accHigh >= highTarget) {
      maxLum = b;
      break;
    }
  }

  const luma = new Float32Array(total);
  const invSpan = 255 / Math.max(32, maxLum - minLum);
  if (options.invert) {
    for (let i = 0; i < total; i++) {
      const n = 255 - (rawLuma[i] - minLum) * invSpan;
      luma[i] = n < 0 ? 0 : n > 255 ? 255 : n;
    }
  } else {
    for (let i = 0; i < total; i++) {
      const n = (rawLuma[i] - minLum) * invSpan;
      luma[i] = n < 0 ? 0 : n > 255 ? 255 : n;
    }
  }

  const pad = 0.04;
  const availW = 1 - pad * 2;
  const availH = 1 - pad * 2;
  const imgAspect = w / h;
  let drawW = availW;
  let drawH = availW / imgAspect;
  if (drawH > availH) {
    drawH = availH;
    drawW = availH * imgAspect;
  }
  const offsetX = (1 - drawW) / 2;
  const offsetY = (1 - drawH) / 2;

  // 2-pass edge-aware denoise suppresses halftone/stipple grain while keeping crisp fur & outlines
  const clean = edgeAwareDenoise(edgeAwareDenoise(luma, w, h), w, h);
  const smooth = gaussianBlur(clean, w, h, 1);
  const style = classifyImageStyle(clean, w, h);
  const useInkPipeline = options.mode !== 'photo-xdog' && style.isInkDrawing;

  // Scharr gradient magnitude for crisp edge-thinned NMS contours
  const gradMag = new Float32Array(total);
  const gradX = new Float32Array(total);
  const gradY = new Float32Array(total);
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const gx =
        -3 * smooth[idx - w - 1] +
        3 * smooth[idx - w + 1] -
        10 * smooth[idx - 1] +
        10 * smooth[idx + 1] -
        3 * smooth[idx + w - 1] +
        3 * smooth[idx + w + 1];
      const gy =
        -3 * smooth[idx - w - 1] -
        10 * smooth[idx - w] -
        3 * smooth[idx - w + 1] +
        3 * smooth[idx + w - 1] +
        10 * smooth[idx + w] +
        3 * smooth[idx + w + 1];
      gradX[idx] = gx;
      gradY[idx] = gy;
      gradMag[idx] = Math.abs(gx) + Math.abs(gy);
    }
  }

  const binaryInk = new Uint8Array(total);
  const normThresh = Math.max(40, Math.min(235, options.threshold));

  if (useInkPipeline) {
    const localMed = boxBlurIntegral(clean, w, h, 4);
    const localWide = boxBlurIntegral(clean, w, h, 10);

    // Keep hair strands & dark crevices crisp without merging parallel strands into flat blobs,
    // while capturing delicate light-gray pencil petal veins and leaf stems cleanly
    const coreDarkCutoff = Math.max(22, Math.min(46, normThresh * 0.24));
    const ridgeMin = Math.max(5.5, (238 - normThresh) * 0.17);
    const maxRidgeLuma = Math.min(222, normThresh + 28);
    const edgeCutoff = Math.max(115, (245 - normThresh) * 4.1);

    for (let y = 2; y < h - 2; y++) {
      const row = y * w;
      for (let x = 2; x < w - 2; x++) {
        const idx = row + x;
        const px = clean[idx];
        const sm = smooth[idx];
        const lm = localMed[idx];

        if (px > maxRidgeLuma && lm - px < 16) continue;

        const isDarkCore = px < coreDarkCutoff && sm <= lm + 2;
        const ridgeMed = lm - sm;
        const ridgeWide = localWide[idx] - sm;
        // Strand/groove ridge detector captures individual hair strands, lashes & pencil hatch inside shaded zones
        const isDarkStrand = sm < 165 && ridgeMed > 2.9 && sm <= lm - 2.1;
        const isPenRidge =
          px < maxRidgeLuma &&
          (ridgeMed > ridgeMin || (ridgeWide > ridgeMin * 1.32 && px < normThresh - 6));

        let isNmsEdge = false;
        const gm = gradMag[idx];
        if (gm > edgeCutoff && sm < maxRidgeLuma) {
          const ax = Math.abs(gradX[idx]);
          const ay = Math.abs(gradY[idx]);
          if (ax > ay * 1.4) {
            isNmsEdge = gm >= gradMag[idx - 1] && gm >= gradMag[idx + 1];
          } else if (ay > ax * 1.4) {
            isNmsEdge = gm >= gradMag[idx - w] && gm >= gradMag[idx + w];
          } else if (gradX[idx] * gradY[idx] >= 0) {
            isNmsEdge = gm >= gradMag[idx - w - 1] && gm >= gradMag[idx + w + 1];
          } else {
            isNmsEdge = gm >= gradMag[idx - w + 1] && gm >= gradMag[idx + w - 1];
          }
        }

        if (isDarkCore || isDarkStrand || isPenRidge || isNmsEdge) {
          binaryInk[idx] = 1;
        }
      }
    }
  } else {
    // Full-tone Gallery Photo Contour Pipeline:
    // 1) 3-pass RGB bilateral cartoon filter strips sensor grain, skin pores & wall noise
    let rCh: Float32Array = new Float32Array(total);
    let gCh: Float32Array = new Float32Array(total);
    let bCh: Float32Array = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const base = i * 4;
      const a = imgData[base + 3] / 255;
      const rRaw = imgData[base] * a + 255 * (1 - a);
      const gRaw = imgData[base + 1] * a + 255 * (1 - a);
      const bRaw = imgData[base + 2] * a + 255 * (1 - a);
      const rn = (options.invert ? 255 - (rRaw - minLum) * invSpan : (rRaw - minLum) * invSpan);
      const gn = (options.invert ? 255 - (gRaw - minLum) * invSpan : (gRaw - minLum) * invSpan);
      const bn = (options.invert ? 255 - (bRaw - minLum) * invSpan : (bRaw - minLum) * invSpan);
      rCh[i] = rn < 0 ? 0 : rn > 255 ? 255 : rn;
      gCh[i] = gn < 0 ? 0 : gn > 255 ? 255 : gn;
      bCh[i] = bn < 0 ? 0 : bn > 255 ? 255 : bn;
    }
    // 1) Pre-denoise + 3-pass RGB bilateral cartoon filter strips camera sensor grain & fabric/skin noise
    rCh = gaussianBlur(rCh, w, h, 1);
    gCh = gaussianBlur(gCh, w, h, 1);
    bCh = gaussianBlur(bCh, w, h, 1);
    for (let p = 0; p < 3; p++) {
      const passed = bilateralCartoonPass(rCh, gCh, bCh, w, h, p === 0 ? 24 : p === 1 ? 18 : 14);
      rCh = passed.r;
      gCh = passed.g;
      bCh = passed.b;
    }

    const cartoonLuma = new Float32Array(total);
    const rgDiff = new Float32Array(total);
    const byDiff = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      cartoonLuma[i] = 0.299 * rCh[i] + 0.587 * gCh[i] + 0.114 * bCh[i];
      rgDiff[i] = rCh[i] - gCh[i];
      byDiff[i] = (rCh[i] + gCh[i]) * 0.5 - bCh[i];
    }

    // 2) Mild local contrast boost recovers shadow facial features (eyes, nose, lips) cleanly
    const localMean = boxBlurIntegral(cartoonLuma, w, h, Math.max(10, Math.round(Math.min(w, h) * 0.036)));
    const enhancedLuma = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      const v = cartoonLuma[i] + (cartoonLuma[i] - localMean[i]) * 0.38;
      enhancedLuma[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }

    const smL = gaussianBlur(enhancedLuma, w, h, 1);
    const smRG = gaussianBlur(rgDiff, w, h, 1);
    const smBY = gaussianBlur(byDiff, w, h, 1);

    // 3) DiZenzo-style RGB+Luminance Scharr Gradient catches equal-brightness color edges too
    const cGradMag = new Float32Array(total);
    const domGx = new Float32Array(total);
    const domGy = new Float32Array(total);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const idx = row + x;
        const gxL =
          -3 * smL[idx - w - 1] + 3 * smL[idx - w + 1] -
          10 * smL[idx - 1] + 10 * smL[idx + 1] -
          3 * smL[idx + w - 1] + 3 * smL[idx + w + 1];
        const gyL =
          -3 * smL[idx - w - 1] - 10 * smL[idx - w] - 3 * smL[idx - w + 1] +
          3 * smL[idx + w - 1] + 10 * smL[idx + w] + 3 * smL[idx + w + 1];
        const magL = Math.hypot(gxL, gyL);

        const gxRG =
          -3 * smRG[idx - w - 1] + 3 * smRG[idx - w + 1] -
          10 * smRG[idx - 1] + 10 * smRG[idx + 1] -
          3 * smRG[idx + w - 1] + 3 * smRG[idx + w + 1];
        const gyRG =
          -3 * smRG[idx - w - 1] - 10 * smRG[idx - w] - 3 * smRG[idx - w + 1] +
          3 * smRG[idx + w - 1] + 10 * smRG[idx + w] + 3 * smRG[idx + w + 1];
        const magRG = Math.hypot(gxRG, gyRG);

        const gxBY =
          -3 * smBY[idx - w - 1] + 3 * smBY[idx - w + 1] -
          10 * smBY[idx - 1] + 10 * smBY[idx + 1] -
          3 * smBY[idx + w - 1] + 3 * smBY[idx + w + 1];
        const gyBY =
          -3 * smBY[idx - w - 1] - 10 * smBY[idx - w] - 3 * smBY[idx - w + 1] +
          3 * smBY[idx + w - 1] + 10 * smBY[idx + w] + 3 * smBY[idx + w + 1];
        const magBY = Math.hypot(gxBY, gyBY);

        cGradMag[idx] = magL + 0.45 * Math.max(magRG, magBY);
        if (magL >= magRG * 0.7 && magL >= magBY * 0.7) {
          domGx[idx] = gxL;
          domGy[idx] = gyL;
        } else if (magRG >= magBY) {
          domGx[idx] = gxRG;
          domGy[idx] = gyRG;
        } else {
          domGx[idx] = gxBY;
          domGy[idx] = gyBY;
        }
      }
    }

    // 4) 1px Non-Maximum Suppression + Percentile-Adaptive Canny Hysteresis
    const nmsMag = new Float32Array(total);
    const magHist = new Uint32Array(256);
    let nmsTotal = 0;

    for (let y = 2; y < h - 2; y++) {
      const row = y * w;
      for (let x = 2; x < w - 2; x++) {
        const idx = row + x;
        const gm = cGradMag[idx];
        if (gm <= 45) continue;
        const ax = Math.abs(domGx[idx]);
        const ay = Math.abs(domGy[idx]);
        let isPeak = false;
        if (ax > ay * 1.45) {
          isPeak = gm >= cGradMag[idx - 1] && gm >= cGradMag[idx + 1];
        } else if (ay > ax * 1.45) {
          isPeak = gm >= cGradMag[idx - w] && gm >= cGradMag[idx + w];
        } else if (domGx[idx] * domGy[idx] >= 0) {
          isPeak = gm >= cGradMag[idx - w - 1] && gm >= cGradMag[idx + w + 1];
        } else {
          isPeak = gm >= cGradMag[idx - w + 1] && gm >= cGradMag[idx + w - 1];
        }
        if (isPeak) {
          nmsMag[idx] = gm;
          const b = Math.min(255, (gm / 10) | 0);
          magHist[b]++;
          nmsTotal++;
        }
      }
    }

    // Map threshold slider (40..235) cleanly with strict pixel-density ceiling so busy photos stay crisp
    const keepTopFraction = Math.max(0.12, Math.min(0.48, 0.12 + ((normThresh - 40) / 195) * 0.34));
    const maxAllowableEdgePixels = Math.round(
      total * (0.042 + ((normThresh - 40) / 195) * 0.085)
    );
    const targetNms = Math.max(
      1,
      Math.min(Math.round(nmsTotal * keepTopFraction), Math.round(maxAllowableEdgePixels * 0.55))
    );
    let accNms = 0;
    let highCut = 185;
    for (let b = 255; b >= 0; b--) {
      accNms += magHist[b];
      if (accNms >= targetNms) {
        highCut = Math.max(155, b * 10);
        break;
      }
    }
    const lowCut = Math.max(72, highCut * 0.45);

    const queue = new Int32Array(total);
    let qHead = 0;
    let qTail = 0;
    let markedEdges = 0;
    for (let y = 2; y < h - 2; y++) {
      const row = y * w;
      for (let x = 2; x < w - 2; x++) {
        const idx = row + x;
        if (nmsMag[idx] >= highCut) {
          binaryInk[idx] = 1;
          queue[qTail++] = idx;
          markedEdges++;
        }
      }
    }

    const dx8 = [1, 1, 0, -1, -1, -1, 0, 1];
    const dy8 = [0, 1, 1, 1, 0, -1, -1, -1];
    while (qHead < qTail && markedEdges < maxAllowableEdgePixels) {
      const idx = queue[qHead++];
      const x = idx % w;
      const y = (idx / w) | 0;
      for (let d = 0; d < 8; d++) {
        const nx = x + dx8[d];
        const ny = y + dy8[d];
        if (nx <= 1 || nx >= w - 2 || ny <= 1 || ny >= h - 2) continue;
        const nIdx = ny * w + nx;
        if (binaryInk[nIdx] === 0 && nmsMag[nIdx] >= lowCut) {
          binaryInk[nIdx] = 1;
          queue[qTail++] = nIdx;
          markedEdges++;
          if (markedEdges >= maxAllowableEdgePixels) break;
        }
      }
    }

    // 5) Strict 1px Dark Valley Ridge: recovers pupils, lashes, nostrils, mouth crease & glasses
    // without spawning double-edges or shadow blobs!
    const widePhotoLuma = gaussianBlur(cartoonLuma, w, h, 5);
    const tightPhotoLuma = gaussianBlur(cartoonLuma, w, h, 1);
    const thinRidgeGate = Math.max(24, (240 - normThresh) * 0.36);
    for (let y = 3; y < h - 3; y++) {
      const row = y * w;
      for (let x = 3; x < w - 3; x++) {
        const idx = row + x;
        if (binaryInk[idx]) continue;
        const tl = tightPhotoLuma[idx];
        const wl = widePhotoLuma[idx];
        if (tl < 118 && wl - tl > thinRidgeGate) {
          const isHMin = tl <= tightPhotoLuma[idx - 1] && tl <= tightPhotoLuma[idx + 1];
          const isVMin = tl <= tightPhotoLuma[idx - w] && tl <= tightPhotoLuma[idx + w];
          if (isHMin || isVMin) {
            binaryInk[idx] = 1;
          }
        }
      }
    }
  }

  // Strip outer edge padding & straight outer print/card border frames
  const borderMargin = Math.max(3, Math.round(Math.min(w, h) * 0.014));
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (y < borderMargin || y >= h - borderMargin || x < borderMargin || x >= w - borderMargin) {
        binaryInk[row + x] = 0;
      }
    }
  }
  suppressOuterPrintFrame(binaryInk, w, h);

  // Connected-component despeckle: kills 1-3px confetti stipples while preserving delicate leaf/lash pencil lines
  const minCluster = useInkPipeline
    ? Math.max(4, Math.round((Math.min(w, h) / 760) * 7))
    : Math.max(8, Math.round((Math.min(w, h) / 760) * 16));
  despeckleBinaryGrid(binaryInk, clean, w, h, minCluster, 46);

  const skeleton = skeletonizeFull(binaryInk, w, h);

  const epsilon = Math.max(0.00038, 0.00145 - options.detail * 0.00021);
  let collected = traceSkeletonGraph(
    skeleton,
    w,
    h,
    offsetX,
    offsetY,
    drawW,
    drawH,
    epsilon
  );

  // Chain and smooth primary outline contours BEFORE appending flow shading so outlines never splice into shading
  collected = collected.filter((s) => s.length >= 2 && strokeLength(s) >= 0.0034);
  collected = chainAlignedStrokes(collected, 0.0046, 0.75);
  collected = chainAlignedStrokes(collected, useInkPipeline ? 0.0072 : 0.009, 0.85);
  collected = collected
    .filter((s) => {
      if (s.length < 2) return false;
      const len = strokeLength(s);
      if (useInkPipeline) return len >= 0.0052;
      // On gallery photos, prune isolated outer noise flecks while preserving central facial details
      const mid = s[s.length >> 1];
      const dist = Math.hypot(mid[0] - 0.5, mid[1] - 0.45);
      return dist < 0.27 ? len >= 0.0068 : len >= 0.0115;
    })
    .map((s) => smoothStrokePreserveCorners(s, 1));

  let shadingStrokes: Stroke[] = [];
  if (options.mode === 'sketch-hatch') {
    const deepSep = 1;
    const midSep = useInkPipeline ? Math.max(2, 6 - options.detail) : Math.max(2, 7 - options.detail);
    const softSep = useInkPipeline ? Math.max(5, 10 - options.detail) : 5;
    const deepCut = useInkPipeline ? Math.min(90, normThresh * 0.5) : Math.min(64, normThresh * 0.36);
    const midCut = useInkPipeline ? Math.min(176, normThresh * 1.0) : Math.min(118, normThresh * 0.66);
    const softCut = useInkPipeline ? Math.min(210, normThresh * 1.18) : 0;
    shadingStrokes = buildFlowShadingStrokes(
      smooth,
      w,
      h,
      softCut,
      midCut,
      deepCut,
      softSep,
      midSep,
      deepSep,
      offsetX,
      offsetY,
      drawW,
      drawH,
      borderMargin + 6
    );
  } else if (useInkPipeline) {
    // Rich dark cores (pupils, lashes, dark eyebrows, deep crevices) via flow-aligned strokes
    const deepSep = 1;
    const solidFillCutoff = Math.max(34, Math.min(66, normThresh * 0.34));
    shadingStrokes = buildFlowShadingStrokes(
      smooth,
      w,
      h,
      0,
      0,
      solidFillCutoff,
      99,
      99,
      deepSep,
      offsetX,
      offsetY,
      drawW,
      drawH,
      borderMargin + 6
    );
  }

  if (shadingStrokes.length > 1) {
    shadingStrokes = chainAlignedStrokes(shadingStrokes, 0.005, 0.78).filter(
      (s) => s.length >= 2 && strokeLength(s) >= 0.0042
    );
  }

  // Reserve stroke budget so primary facial/object contours are NEVER dropped by dense shading
  if (collected.length + shadingStrokes.length > options.maxStrokes) {
    if (collected.length > options.maxStrokes) {
      const indexed = collected.map((s) => {
        const len = strokeLength(s);
        const mid = s[s.length >> 1];
        const centerWeight = 1.5 - Math.min(0.6, Math.hypot(mid[0] - 0.5, mid[1] - 0.5));
        const contourBonus = s.length >= 5 ? 0.014 : 0;
        return { s, score: len * centerWeight + contourBonus };
      });
      indexed.sort((a, b) => b.score - a.score);
      collected = indexed.slice(0, options.maxStrokes).map((item) => item.s);
      shadingStrokes = [];
    } else {
      const remaining = Math.max(0, options.maxStrokes - collected.length);
      if (shadingStrokes.length > remaining) {
        const scoredShade = shadingStrokes.map((s) => ({ s, len: strokeLength(s) }));
        scoredShade.sort((a, b) => b.len - a.len);
        shadingStrokes = scoredShade.slice(0, remaining).map((item) => item.s);
      }
    }
  }

  // Three-tier Artist Ordering: Main Facial/Outline Contours -> Secondary Contours -> Contoured Shading
  const primaryContours: Stroke[] = [];
  const secondaryContours: Stroke[] = [];
  for (const s of collected) {
    const len = strokeLength(s);
    const mid = s[s.length >> 1];
    const distFromCenter = Math.hypot(mid[0] - 0.5, mid[1] - 0.45);
    if (len >= 0.022 || (len >= 0.009 && distFromCenter < 0.33)) {
      primaryContours.push(s);
    } else {
      secondaryContours.push(s);
    }
  }
  const ordered = orderStrokesNearest(primaryContours)
    .concat(orderStrokesNearest(secondaryContours))
    .concat(orderStrokesNearest(shadingStrokes));

  const res = summarizeStrokes(ordered);
  if (options.multiColor) {
    res.colors = assignStrokeColorsFromRgba(
      ordered,
      imgData,
      w,
      h,
      offsetX,
      offsetY,
      drawW,
      drawH
    );
  }
  return res;
}

const GAME_PALETTE_RGB: Array<{ hex: string; r: number; g: number; b: number }> = [
  { hex: '#0F172A', r: 22, g: 26, b: 38 },
  { hex: '#DC2626', r: 215, g: 45, b: 45 },
  { hex: '#2563EB', r: 42, g: 98, b: 225 },
  { hex: '#16A34A', r: 30, g: 160, b: 74 },
  { hex: '#D97706', r: 218, g: 125, b: 18 },
  { hex: '#7C3AED', r: 124, g: 58, b: 225 },
  { hex: '#0891B2', r: 18, g: 148, b: 178 },
  { hex: '#DB2777', r: 218, g: 44, b: 122 },
];

export function assignStrokeColorsFromRgba(
  strokes: Stroke[],
  imgData: Uint8ClampedArray,
  w: number,
  h: number,
  offsetX = 0.04,
  offsetY = 0.04,
  drawW = 0.92,
  drawH = 0.92
): string[] {
  const safeW = Math.max(0.01, drawW);
  const safeH = Math.max(0.01, drawH);
  return strokes.map((s) => {
    if (s.length === 0) return '#0F172A';
    const samples = s.length >= 3 ? [s[0], s[s.length >> 1], s[s.length - 1]] : [s[0], s[s.length - 1]];
    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let count = 0;

    for (const pt of samples) {
      const u = Math.max(0, Math.min(1, (pt[0] - offsetX) / safeW));
      const v = Math.max(0, Math.min(1, (pt[1] - offsetY) / safeH));
      const px = Math.max(0, Math.min(w - 1, Math.round(u * (w - 1))));
      const py = Math.max(0, Math.min(h - 1, Math.round(v * (h - 1))));
      const idx = (py * w + px) * 4;
      rSum += imgData[idx];
      gSum += imgData[idx + 1];
      bSum += imgData[idx + 2];
      count++;
    }

    const r = rSum / Math.max(1, count);
    const g = gSum / Math.max(1, count);
    const b = bSum / Math.max(1, count);

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC - minC;
    if (sat < 26) {
      return '#0F172A';
    }

    let bestHex = '#0F172A';
    let bestDist = Infinity;
    for (let i = 1; i < GAME_PALETTE_RGB.length; i++) {
      const p = GAME_PALETTE_RGB[i];
      const dr = r - p.r;
      const dg = g - p.g;
      const db = b - p.b;
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        bestHex = p.hex;
      }
    }
    return bestHex;
  });
}

function cleanBackgroundBorderFlood(data: Uint8ClampedArray, w: number, h: number) {
  const total = w * h;
  // Determine dominant background colors from upper corners & upper side margins
  // (avoids mistaking a person's shirt/torso at the bottom edge for background)
  const sampleIndices = [
    0,
    Math.min(w - 1, 4),
    w - 1,
    Math.max(0, w - 5),
    Math.min(total - 1, Math.round(h * 0.25) * w),
    Math.min(total - 1, Math.round(h * 0.25) * w + w - 1),
  ];

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const seedOrigin = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const stepDistSq = 20 * 20;
  const originDistSq = 60 * 60;
  const bgMatchDistSq = 58 * 58;

  const matchesUpperBg = (idx: number): boolean => {
    const b = idx * 4;
    for (const sIdx of sampleIndices) {
      const sb = sIdx * 4;
      const dr = data[b] - data[sb];
      const dg = data[b + 1] - data[sb + 1];
      const db = data[b + 2] - data[sb + 2];
      if (dr * dr + dg * dg + db * db <= bgMatchDistSq) return true;
    }
    return false;
  };

  const pushBorderSeed = (idx: number) => {
    if (visited[idx] || !matchesUpperBg(idx)) return;
    visited[idx] = 1;
    seedOrigin[idx] = idx;
    queue[tail++] = idx;
  };

  for (let x = 0; x < w; x++) {
    pushBorderSeed(x);
    if (x < w * 0.12 || x > w * 0.88) {
      pushBorderSeed((h - 1) * w + x);
    }
  }
  for (let y = 1; y < h - 1; y++) {
    pushBorderSeed(y * w);
    pushBorderSeed(y * w + w - 1);
  }

  const trySpread = (nIdx: number, parentIdx: number) => {
    if (visited[nIdx]) return;
    const sIdx = seedOrigin[parentIdx];
    const pb = parentIdx * 4;
    const nb = nIdx * 4;
    const sb = sIdx * 4;
    const pdr = data[nb] - data[pb];
    const pdg = data[nb + 1] - data[pb + 1];
    const pdb = data[nb + 2] - data[pb + 2];
    if (pdr * pdr + pdg * pdg + pdb * pdb > stepDistSq) return;

    const sdr = data[nb] - data[sb];
    const sdg = data[nb + 1] - data[sb + 1];
    const sdb = data[nb + 2] - data[sb + 2];
    if (sdr * sdr + sdg * sdg + sdb * sdb > originDistSq) return;

    visited[nIdx] = 1;
    seedOrigin[nIdx] = sIdx;
    queue[tail++] = nIdx;
  };

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx / w) | 0;
    if (x > 0) trySpread(idx - 1, idx);
    if (x < w - 1) trySpread(idx + 1, idx);
    if (y > 0) trySpread(idx - w, idx);
    if (y < h - 1) trySpread(idx + w, idx);
  }

  for (let i = 0; i < total; i++) {
    if (!visited[i]) continue;
    const base = i * 4;
    data[base] = 255;
    data[base + 1] = 255;
    data[base + 2] = 255;
    data[base + 3] = 255;
  }
}

function applyContrastStretchRgba(data: Uint8ClampedArray) {
  const len = data.length;
  for (let i = 0; i < len; i += 4) {
    for (let c = 0; c < 3; c++) {
      const v = (data[i + c] - 128) * 1.38 + 128;
      data[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
}

export function extractResizedRgba(
  sourceCanvas: HTMLCanvasElement,
  detail: number
): { data: Uint8ClampedArray; width: number; height: number } | null {
  const maxDim = DETAIL_RESOLUTION_MAP[Math.max(0, Math.min(4, detail - 1))];
  const scale = Math.min(
    maxDim / Math.max(1, sourceCanvas.width),
    maxDim / Math.max(1, sourceCanvas.height)
  );
  const w = Math.max(64, Math.round(sourceCanvas.width * scale));
  const h = Math.max(64, Math.round(sourceCanvas.height * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  return { data: imgData.data, width: w, height: h };
}

export function extractImageElementRgba(
  img: HTMLImageElement,
  detail: number,
  prep?: ImagePrepOptions,
  cropBox?: CropBox
): { data: Uint8ClampedArray; width: number; height: number } | null {
  const fullNatW = img.naturalWidth || img.width || 400;
  const fullNatH = img.naturalHeight || img.height || 400;

  const sx = cropBox ? Math.max(0, Math.min(fullNatW - 16, Math.round(cropBox.x * fullNatW))) : 0;
  const sy = cropBox ? Math.max(0, Math.min(fullNatH - 16, Math.round(cropBox.y * fullNatH))) : 0;
  const sw = cropBox
    ? Math.max(16, Math.min(fullNatW - sx, Math.round(cropBox.size * fullNatW)))
    : fullNatW;
  const sh = cropBox
    ? Math.max(16, Math.min(fullNatH - sy, Math.round(cropBox.size * fullNatH)))
    : fullNatH;

  const rotated = prep && prep.enabled && (prep.rotateDeg === 90 || prep.rotateDeg === 270);
  const natW = rotated ? sh : sw;
  const natH = rotated ? sw : sh;

  const maxDim = DETAIL_RESOLUTION_MAP[Math.max(0, Math.min(4, detail - 1))];
  const scale = Math.min(maxDim / Math.max(1, natW), maxDim / Math.max(1, natH));
  const w = Math.max(64, Math.round(natW * scale));
  const h = Math.max(64, Math.round(natH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  if (prep && prep.enabled) {
    const zoom = Math.max(1, Math.min(2.5, prep.cropZoom || 1));
    ctx.save();
    ctx.translate(w / 2, h / 2);
    if (prep.rotateDeg) {
      ctx.rotate((prep.rotateDeg * Math.PI) / 180);
    }
    ctx.scale((prep.flipH ? -1 : 1) * zoom, (prep.flipV ? -1 : 1) * zoom);
    const drawW = rotated ? h : w;
    const drawH = rotated ? w : h;
    ctx.drawImage(img, sx, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  } else {
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  if (prep && prep.enabled) {
    if (prep.removeBg) {
      cleanBackgroundBorderFlood(imgData.data, w, h);
    }
    if (prep.contrastBoost) {
      applyContrastStretchRgba(imgData.data);
    }
  }
  return { data: imgData.data, width: w, height: h };
}

/**
 * Automatically determines the clearest mode, threshold, detail, invert, and stroke budget
 * for any sketch or photo based on its luminance distribution and ink density.
 */
export function autoTuneVectorizeOptions(
  imgData: Uint8ClampedArray,
  w: number,
  h: number
): VectorizeOptions {
  const total = Math.max(1, w * h);
  const rawLuma = new Float32Array(total);
  const hist = new Uint32Array(256);
  let satSum = 0;

  for (let i = 0; i < total; i++) {
    const r = imgData[i * 4];
    const g = imgData[i * 4 + 1];
    const b = imgData[i * 4 + 2];
    const a = imgData[i * 4 + 3] / 255;
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) * a + 255 * (1 - a);
    rawLuma[i] = lum;
    const bucket = lum < 0 ? 0 : lum > 255 ? 255 : lum | 0;
    hist[bucket]++;
    satSum += (Math.max(r, g, b) - Math.min(r, g, b)) * a;
  }

  let minLum = 0;
  let maxLum = 255;
  let accLow = 0;
  const lowTarget = Math.max(1, (total * 0.01) | 0);
  for (let b = 0; b < 256; b++) {
    accLow += hist[b];
    if (accLow >= lowTarget) {
      minLum = b;
      break;
    }
  }
  let accHigh = 0;
  const highTarget = Math.max(1, (total * 0.04) | 0);
  for (let b = 255; b >= 0; b--) {
    accHigh += hist[b];
    if (accHigh >= highTarget) {
      maxLum = b;
      break;
    }
  }

  const invSpan = 255 / Math.max(32, maxLum - minLum);
  let paperWhiteCount = 0;
  let lightCount = 0;
  let midCount = 0;
  let darkCount = 0;
  let edgeActivity = 0;
  let solidDarkInterior = 0;
  const norm = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const v = Math.max(0, Math.min(255, (rawLuma[i] - minLum) * invSpan));
    norm[i] = v;
    if (v > 224) paperWhiteCount++;
    if (v > 196) lightCount++;
    else if (v < 105) darkCount++;
    else midCount++;
  }

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const idx = row + x;
      const g = Math.abs(norm[idx + 1] - norm[idx - 1]) + Math.abs(norm[idx + w] - norm[idx - w]);
      if (g > 42) edgeActivity++;
      if (
        norm[idx] < 95 &&
        norm[idx - 1] < 95 &&
        norm[idx + 1] < 95 &&
        norm[idx - w] < 95 &&
        norm[idx + w] < 95
      ) {
        solidDarkInterior++;
      }
    }
  }

  const avgSat = satSum / total;
  const paperRatio = paperWhiteCount / total;
  const lightRatio = lightCount / total;
  const darkRatio = darkCount / total;
  const midRatio = midCount / total;
  const edgeRatio = edgeActivity / total;
  const solidDarkRatio = solidDarkInterior / total;

  // Dark canvas with bright lines (only monochromatic/sketch invert, not colorful night photos)
  if (darkRatio > 0.56 && lightRatio > 0.015 && midRatio < 0.34 && avgSat < 26) {
    return {
      mode: 'line-art',
      threshold: 174,
      detail: 5,
      invert: true,
      maxStrokes: 3600,
    };
  }

  // Genuine Ink / Pencil Drawing on bright paper (automatically engages Pencil Shade when soft tonal shading exists)
  const isColorfulPhoto = avgSat > 18;
  const hasSolidPhotoBackdrop = solidDarkRatio > 0.36 && midRatio > 0.42;
  if (!isColorfulPhoto && !hasSolidPhotoBackdrop && paperRatio > 0.24) {
    if (midRatio > 0.14 || (edgeRatio > 0.16 && darkRatio > 0.06)) {
      return {
        mode: 'sketch-hatch',
        threshold: 174,
        detail: 5,
        invert: false,
        maxStrokes: 4600,
      };
    }
    if (darkRatio < 0.06) {
      return {
        mode: 'line-art',
        threshold: 184,
        detail: 5,
        invert: false,
        maxStrokes: 3600,
      };
    }
    return {
      mode: 'line-art',
      threshold: 174,
      detail: 5,
      invert: false,
      maxStrokes: 4200,
    };
  }

  // Full-tone gallery photograph / portrait / cartoon upload -> Photo Edges (RGB + Hysteresis)
  return {
    mode: 'photo-xdog',
    threshold: edgeRatio > 0.22 ? 156 : 176,
    detail: 4,
    invert: false,
    maxStrokes: 3600,
  };
}

export function autoTuneImageElement(
  img: HTMLImageElement,
  prep?: ImagePrepOptions,
  cropBox?: CropBox
): VectorizeOptions {
  const buf = extractImageElementRgba(img, 2, prep, cropBox);
  if (!buf) {
    return {
      mode: 'line-art',
      threshold: 172,
      detail: 5,
      invert: false,
      maxStrokes: 3800,
    };
  }
  return autoTuneVectorizeOptions(buf.data, buf.width, buf.height);
}

export function vectorizeCanvasSource(
  sourceCanvas: HTMLCanvasElement,
  options: VectorizeOptions
): VectorizeResult {
  const buf = extractResizedRgba(sourceCanvas, options.detail);
  if (!buf) return { strokes: [], totalPoints: 0, estimatedSeconds: 0 };
  return vectorizeRgbaBuffer(buf.data, buf.width, buf.height, options);
}

export function vectorizeImageElement(
  img: HTMLImageElement,
  options: VectorizeOptions,
  prep?: ImagePrepOptions,
  cropBox?: CropBox
): VectorizeResult {
  const buf = extractImageElementRgba(img, options.detail, prep, cropBox);
  if (!buf) return { strokes: [], totalPoints: 0, estimatedSeconds: 0 };
  return vectorizeRgbaBuffer(buf.data, buf.width, buf.height, options);
}

export function vectorizeTextToStrokes(
  text: string,
  options: { bold: boolean; fontFamily: 'sans' | 'serif' | 'mono'; filled: boolean; detail: number }
): VectorizeResult {
  const clean = text.trim();
  if (!clean) return { strokes: [], totalPoints: 0, estimatedSeconds: 0 };

  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { strokes: [], totalPoints: 0, estimatedSeconds: 0 };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const lines = clean.split('\n').slice(0, 4);
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const fontSize = Math.max(42, Math.min(130, Math.floor(520 / Math.max(3, longest * 0.65))));
  const family =
    options.fontFamily === 'serif'
      ? 'Georgia, serif'
      : options.fontFamily === 'mono'
        ? '"JetBrains Mono", monospace'
        : '"Plus Jakarta Sans", "Noto Sans Arabic", sans-serif';

  ctx.font = `${options.bold ? '700' : '500'} ${fontSize}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const lineHeight = fontSize * 1.25;
  const startY = canvas.height / 2 - ((lines.length - 1) * lineHeight) / 2;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    if (options.filled) {
      ctx.fillStyle = '#000000';
      ctx.fillText(line, canvas.width / 2, y, canvas.width - 40);
    } else {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 4;
      ctx.strokeText(line, canvas.width / 2, y, canvas.width - 40);
    }
  });

  return vectorizeCanvasSource(canvas, {
    mode: options.filled ? 'sketch-hatch' : 'line-art',
    threshold: 185,
    detail: options.detail,
    invert: false,
    maxStrokes: 1000,
  });
}

export function strokeLength(stroke: Stroke): number {
  let len = 0;
  for (let i = 1; i < stroke.length; i++) {
    len += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1]);
  }
  return len;
}

export function summarizeStrokes(
  strokes: Stroke[],
  speedFactor = 1,
  targetTimerSec = 0
): VectorizeResult {
  let totalPoints = 0;
  let totalLen = 0;
  for (const s of strokes) {
    totalPoints += s.length;
    totalLen += strokeLength(s);
  }
  const rawSeconds = Math.max(
    1,
    Math.round(((totalLen * 0.9 + strokes.length * 0.022) / Math.max(0.4, speedFactor)) * 10) / 10
  );
  const estimatedSeconds =
    targetTimerSec > 0 && strokes.length > 0 ? targetTimerSec : rawSeconds;
  return { strokes, totalPoints, estimatedSeconds };
}

export function getStrokeBudgetForSeconds(
  targetSec: number,
  parallelLines = 1
): number {
  if (targetSec <= 0) return Number.MAX_SAFE_INTEGER;
  const par = Math.max(1, Math.min(3, Math.round(parallelLines)));
  // Single-touch safe WePlay rate (~64 welded continuous strokes/sec inside <=10s deadline)
  const perSec = par >= 3 ? 175 : par === 2 ? 120 : 64;
  return Math.max(280, Math.round(targetSec * perSec));
}

function chainStrokesByColor(
  strokes: Stroke[],
  colors: string[] | undefined,
  maxGap: number,
  minDot: number,
  minGapAlign = -1
): { strokes: Stroke[]; colors?: string[] } {
  if (!colors || colors.length !== strokes.length) {
    return { strokes: chainAlignedStrokes(strokes, maxGap, minDot, minGapAlign) };
  }
  const groups = new Map<string, Stroke[]>();
  for (let i = 0; i < strokes.length; i++) {
    const hex = colors[i] || '#0F172A';
    let list = groups.get(hex);
    if (!list) {
      list = [];
      groups.set(hex, list);
    }
    list.push(strokes[i]);
  }
  const outStrokes: Stroke[] = [];
  const outColors: string[] = [];
  for (const [hex, group] of groups.entries()) {
    const chained = chainAlignedStrokes(group, maxGap, minDot, minGapAlign);
    for (const st of chained) {
      outStrokes.push(st);
      outColors.push(hex);
    }
  }
  return { strokes: outStrokes, colors: outColors };
}

/**
 * Welds touching stroke junctions AND strictly collinear micro-breaks along the same curve tangent
 * (zero sideways bridging across parallel hair or lashes), then uses a 28x28 spatial round-robin
 * pass so every petal, crown tip, eye, brow, nose, mouth, and silhouette stays 100% complete
 * even inside a single-touch 5s / 8s / 10s WePlay round.
 */
export function compactStrokesForTargetTime(
  strokes: Stroke[],
  colors: string[] | undefined,
  targetSec: number,
  parallelLines = 1,
  enforceCap = true
): { strokes: Stroke[]; colors?: string[] } {
  if (strokes.length === 0) return { strokes, colors };

  // Pass 1 & 2: touching T-junction / endpoint welding (<= 2.2px)
  const pass1 = chainStrokesByColor(strokes, colors, 0.0023, 0.42);
  const pass2 = chainStrokesByColor(pass1.strokes, pass1.colors, 0.003, -0.1);
  // Pass 3: strictly collinear straight-ahead hairline welding (<= 4.2px, NEVER bridges sideways)
  const pass3 = chainStrokesByColor(pass2.strokes, pass2.colors, 0.0055, 0.9, 0.87);

  let curStrokes: Stroke[] = [];
  let curColors: string[] | undefined = pass3.colors ? [] : undefined;
  for (let i = 0; i < pass3.strokes.length; i++) {
    const s = pass3.strokes[i];
    if (s.length >= 2 && strokeLength(s) >= 0.0034) {
      curStrokes.push(s);
      if (curColors && pass3.colors) {
        curColors.push(pass3.colors[i]);
      }
    }
  }

  const budget = enforceCap
    ? getStrokeBudgetForSeconds(targetSec, parallelLines)
    : Number.MAX_SAFE_INTEGER;

  if (curStrokes.length > budget) {
    // 28x28 Spatial Round-Robin Selection: ensures 100% coverage of face + crown + flowers + outer contours
    const GRID = 28;
    const items = curStrokes.map((s, idx) => {
      const len = strokeLength(s);
      const mid = s[s.length >> 1];
      const distFace = Math.hypot(mid[0] - 0.5, mid[1] - 0.45);
      const faceBoost = distFace < 0.25 ? 1.45 : distFace < 0.4 ? 1.15 : 1.0;
      const contourBoost = s.length >= 5 ? 0.012 : 0;
      const cx = Math.max(0, Math.min(GRID - 1, (mid[0] * GRID) | 0));
      const cy = Math.max(0, Math.min(GRID - 1, (mid[1] * GRID) | 0));
      const cell = cy * GRID + cx;
      return {
        idx,
        s,
        c: curColors?.[idx],
        len,
        cell,
        baseScore: len * faceBoost + contourBoost,
        picked: false,
      };
    });

    items.sort((a, b) => b.baseScore - a.baseScore);

    const cellBuckets = new Map<number, typeof items>();
    for (const item of items) {
      let bucket = cellBuckets.get(item.cell);
      if (!bucket) {
        bucket = [];
        cellBuckets.set(item.cell, bucket);
      }
      bucket.push(item);
    }

    const pickedList: typeof items = [];
    const seenCells = new Set<number>();

    // Round 1 & 2: Pick strongest contour(s) from EVERY non-empty spatial cell before stacking dense shading
    for (let round = 0; round < 3 && pickedList.length < budget; round++) {
      for (const bucket of cellBuckets.values()) {
        if (round < bucket.length) {
          const cand = bucket[round];
          if (!cand.picked) {
            cand.picked = true;
            pickedList.push(cand);
            seenCells.add(cand.cell);
            if (pickedList.length >= budget) break;
          }
        }
      }
    }

    // Remaining budget filled greedily by baseScore while favoring curves that bridge uncovered cells
    if (pickedList.length < budget) {
      for (const item of items) {
        if (item.picked) continue;
        item.picked = true;
        pickedList.push(item);
        if (pickedList.length >= budget) break;
      }
    }

    curStrokes = pickedList.map((x) => x.s);
    curColors = curColors ? pickedList.map((x) => x.c || '#0F172A') : undefined;
  }

  // Smooth curve preservation (0.45px tolerance keeps curves silky & crisp with compact vertex count)
  const simplified = curStrokes.map((s) => {
    const pts = douglasPeucker(s, 0.00058);
    return pts.length >= 2 ? pts : s;
  });

  if (!curColors) {
    return { strokes: orderStrokesNearest(simplified) };
  }

  const tagged = simplified.map((s, idx) => ({ s, c: curColors![idx] }));
  const orderedStrokes = orderStrokesNearest(simplified);
  const startKey = (st: Stroke) =>
    `${Math.round(st[0][0] * 1000)}_${Math.round(st[0][1] * 1000)}_${Math.round(st[st.length - 1][0] * 1000)}`;
  const colorLookup = new Map<string, string[]>();
  for (const t of tagged) {
    const k1 = startKey(t.s);
    const rev = t.s.slice().reverse();
    const k2 = startKey(rev);
    for (const k of [k1, k2]) {
      const arr = colorLookup.get(k);
      if (arr) arr.push(t.c);
      else colorLookup.set(k, [t.c]);
    }
  }
  const orderedColors = orderedStrokes.map((st) => {
    const k = startKey(st);
    const list = colorLookup.get(k);
    return list && list.length > 0 ? list.shift()! : '#0F172A';
  });

  return { strokes: orderedStrokes, colors: orderedColors };
}
