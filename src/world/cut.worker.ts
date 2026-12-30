import { FLIGHT } from '../film/buildStages'

/**
 * Geometry work for buildings that assemble themselves: cutting meshes into pieces and tracing their outlines.
 * Runs off the main thread because the statues alone have fifty thousand triangles.
 */
export interface Band {
  /** Highest piece centre that belongs to this band */
  top: number
  /** Construction time in which the band is laid, bottom first; a negative start leaves the band out */
  start: number
  end: number
}
export interface PieceJob {
  kind: 'pieces'
  id: number
  position: Float32Array
  index: Uint32Array
  /** Width and height of one piece in metres */
  cell: [number, number]
  bands: Band[]
  /** Lowest and highest point of everything that goes up together; without it a surface only knows its own height */
  rise?: [number, number]
}
export interface LineJob {
  kind: 'lines'
  id: number
  position: Float32Array
  index: Uint32Array
  mode: 'edges' | 'contour'
  /** Shortest edge to draw, or distance between contours */
  step: number
}
export interface PieceResult {
  id: number
  /** Three source vertices and their weights for every new vertex */
  source: Uint32Array
  weight: Float32Array
  pivot: Float32Array
  /** Landing time and a random number */
  time: Float32Array
}
export interface LineResult {
  id: number
  /** x, y, z pairs, one pair per line */
  lines: Float32Array
}

const scope = self as unknown as {
  onmessage: (e: MessageEvent<PieceJob | LineJob>) => void
  postMessage: (m: PieceResult | LineResult, t: Transferable[]) => void
}

type Corner = { p: [number, number, number]; w: [number, number, number] }

function halves(poly: Corner[], axis: number, at: number): [Corner[], Corner[]] {
  const low: Corner[] = []
  const high: Corner[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const da = a.p[axis] - at
    const db = b.p[axis] - at
    if (da <= 0) low.push(a)
    if (da >= 0) high.push(a)
    if (da * db < 0) {
      const t = da / (da - db)
      const mix = (x: [number, number, number], y: [number, number, number]) =>
        [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t] as [number, number, number]
      const c = { p: mix(a.p, b.p), w: mix(a.w, b.w) }
      low.push(c)
      high.push(c)
    }
  }
  return [low, high]
}

function slabs(poly: Corner[], axis: number, size: number, offset: number): { poly: Corner[]; cell: number }[] {
  let lo = Infinity
  let hi = -Infinity
  for (const c of poly) {
    lo = Math.min(lo, c.p[axis])
    hi = Math.max(hi, c.p[axis])
  }
  const first = Math.floor((lo - offset) / size + 1e-4)
  const last = Math.ceil((hi - offset) / size - 1e-4) - 1
  if (last <= first) return [{ poly, cell: first }]
  const out: { poly: Corner[]; cell: number }[] = []
  let rest = poly
  for (let k = first; k < last; k++) {
    const [low, high] = halves(rest, axis, (k + 1) * size + offset)
    if (low.length > 2) out.push({ poly: low, cell: k })
    rest = high
  }
  if (rest.length > 2) out.push({ poly: rest, cell: last })
  return out
}

function pieces({ id, position, index, cell, bands, rise }: PieceJob) {
  const count = position.length / 3
  const parent = new Uint32Array(count)
  for (let i = 0; i < count; i++) parent[i] = i
  const root = (i: number) => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]]
      i = parent[i]
    }
    return i
  }
  const join = (a: number, b: number) => {
    const x = root(a)
    const y = root(b)
    if (x !== y) parent[x] = y
  }
  // Vertices split for normals or UVs still belong to one part
  const seen = new Map<string, number>()
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(position[i * 3] * 400)},${Math.round(position[i * 3 + 1] * 400)},${Math.round(position[i * 3 + 2] * 400)}`
    const first = seen.get(k)
    if (first === undefined) seen.set(k, i)
    else join(first, i)
  }
  const tris = index.length / 3
  for (let t = 0; t < tris; t++) {
    join(index[t * 3], index[t * 3 + 1])
    join(index[t * 3], index[t * 3 + 2])
  }
  const bounds = new Map<number, number[]>()
  for (let i = 0; i < count; i++) {
    const r = root(i)
    let b = bounds.get(r)
    if (!b) bounds.set(r, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]))
    for (let a = 0; a < 3; a++) {
      const v = position[i * 3 + a]
      if (v < b[a]) b[a] = v
      if (v > b[a + 3]) b[a + 3] = v
    }
  }

  const [w, h] = cell
  const ids = new Map<string, number>()
  const box: number[][] = []
  const faces: { piece: number; poly: Corner[]; src: [number, number, number] }[] = []
  const put = (key: string, poly: Corner[], src: [number, number, number]) => {
    let p = ids.get(key)
    if (p === undefined) {
      ids.set(key, (p = ids.size))
      box.push([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
    }
    const q = box[p]
    for (const c of poly)
      for (let k = 0; k < 3; k++) {
        if (c.p[k] < q[k]) q[k] = c.p[k]
        if (c.p[k] > q[k + 3]) q[k + 3] = c.p[k]
      }
    faces.push({ piece: p, poly, src })
  }
  for (let t = 0; t < tris; t++) {
    const src: [number, number, number] = [index[t * 3], index[t * 3 + 1], index[t * 3 + 2]]
    const at = (v: number) => [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]] as [number, number, number]
    const tri: Corner[] = [
      { p: at(src[0]), w: [1, 0, 0] },
      { p: at(src[1]), w: [0, 1, 0] },
      { p: at(src[2]), w: [0, 0, 1] },
    ]
    const r = root(src[0])
    const b = bounds.get(r)!
    if (b[3] - b[0] < w * 1.6 && b[5] - b[2] < w * 1.6 && b[4] - b[1] < h * 2.6) {
      put(`${r}`, tri, src)
      continue
    }
    const size = Math.max(...[0, 1, 2].map((k) => Math.max(tri[0].p[k], tri[1].p[k], tri[2].p[k]) - Math.min(tri[0].p[k], tri[1].p[k], tri[2].p[k])))
    if (size < Math.min(w, h) * 0.6) {
      // Fine meshes are cut along their own edges
      const m = [0, 1, 2].map((k) => (tri[0].p[k] + tri[1].p[k] + tri[2].p[k]) / 3)
      const row = Math.floor(m[1] / h)
      const shift = row % 2 ? w / 2 : 0
      put(`${r}:${row}:${Math.floor((m[0] - shift) / w)}:${Math.floor((m[2] - shift) / w)}`, tri, src)
      continue
    }
    for (const row of slabs(tri, 1, h, 0)) {
      const shift = row.cell % 2 ? w / 2 : 0
      for (const col of slabs(row.poly, 0, w, shift)) {
        for (const deep of slabs(col.poly, 2, w, shift)) put(`${r}:${row.cell}:${col.cell}:${deep.cell}`, deep.poly, src)
      }
    }
  }

  const foot = rise ? rise[0] : Math.min(...box.map((q) => (q[1] + q[4]) / 2))
  const crown = rise ? rise[1] : Math.max(...box.map((q) => (q[1] + q[4]) / 2))
  const low = bands.map((_, i) => (i ? bands[i - 1].top : foot))
  const high = bands.map((b) => Math.min(b.top, crown))
  const times = box.map((q, p) => {
    const y = (q[1] + q[4]) / 2
    const i = Math.max(0, bands.findIndex((b) => y <= b.top))
    const b = bands[i]
    if (b.start < 0) return -1
    const order = Math.max(0, Math.min(1, (y - low[i]) / Math.max(0.01, high[i] - low[i])))
    return b.start + (b.end - b.start - FLIGHT) * (order * 0.8 + ((p * 0.6180339887) % 1) * 0.2)
  })

  let n = 0
  for (const f of faces) if (times[f.piece] >= 0) n += (f.poly.length - 2) * 3
  const source = new Uint32Array(n * 3)
  const weight = new Float32Array(n * 3)
  const pivot = new Float32Array(n * 3)
  const time = new Float32Array(n * 2)
  let v = 0
  for (const f of faces) {
    if (times[f.piece] < 0) continue
    const q = box[f.piece]
    for (let i = 1; i < f.poly.length - 1; i++) {
      for (const c of [f.poly[0], f.poly[i], f.poly[i + 1]]) {
        source.set(f.src, v * 3)
        weight.set(c.w, v * 3)
        pivot.set([(q[0] + q[3]) / 2, (q[1] + q[4]) / 2, (q[2] + q[5]) / 2], v * 3)
        time.set([times[f.piece], (f.piece * 0.7548776662) % 1], v * 2)
        v++
      }
    }
  }
  scope.postMessage({ id, source, weight, pivot, time }, [source.buffer, weight.buffer, pivot.buffer, time.buffer])
}

function lines({ id, position, index, mode, step }: LineJob) {
  const out: number[] = []
  const at = (v: number) => [position[v * 3], position[v * 3 + 1], position[v * 3 + 2]]
  const tris = index.length / 3
  if (mode === 'contour') {
    for (let t = 0; t < tris; t++) {
      const p = [at(index[t * 3]), at(index[t * 3 + 1]), at(index[t * 3 + 2])]
      for (const [axis, size] of [[1, step], [0, step * 1.5]] as const) {
        const lo = Math.min(p[0][axis], p[1][axis], p[2][axis])
        const hi = Math.max(p[0][axis], p[1][axis], p[2][axis])
        for (let k = Math.ceil(lo / size); k * size < hi; k++) {
          const c = k * size
          const hit: number[][] = []
          for (let e = 0; e < 3; e++) {
            const a = p[e]
            const b = p[(e + 1) % 3]
            if ((a[axis] - c) * (b[axis] - c) < 0) {
              const u = (c - a[axis]) / (b[axis] - a[axis])
              hit.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u])
            }
          }
          if (hit.length === 2) out.push(...hit[0], ...hit[1])
        }
      }
    }
  } else {
    const edges = new Map<string, { a: number[]; b: number[]; n: number[] | null }>()
    const key = (p: number[]) => `${Math.round(p[0] * 200)},${Math.round(p[1] * 200)},${Math.round(p[2] * 200)}`
    for (let t = 0; t < tris; t++) {
      const p = [at(index[t * 3]), at(index[t * 3 + 1]), at(index[t * 3 + 2])]
      const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]]
      const v = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]]
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const l = Math.hypot(n[0], n[1], n[2])
      if (l < 1e-9) continue
      for (let k = 0; k < 3; k++) n[k] /= l
      for (let e = 0; e < 3; e++) {
        const a = p[e]
        const b = p[(e + 1) % 3]
        const ka = key(a)
        const kb = key(b)
        const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`
        const found = edges.get(k)
        if (!found) edges.set(k, { a, b, n })
        else if (found.n && found.n[0] * n[0] + found.n[1] * n[1] + found.n[2] * n[2] > 0.82) edges.delete(k)
        else found.n = null
      }
    }
    for (const { a, b } of edges.values()) if (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > step) out.push(...a, ...b)
  }
  const result = new Float32Array(out)
  scope.postMessage({ id, lines: result }, [result.buffer])
}

scope.onmessage = ({ data }) => (data.kind === 'pieces' ? pieces(data) : lines(data))
