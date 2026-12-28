import * as THREE from 'three'

/**
 * Finds the single panes in a mesh of windows and tells every corner where it sits in its own pane:
 * metres from the middle, half the width and half the height, plus a number that decides who lives behind it.
 * Glass without panes of its own (curtain walls) keeps the default and is divided into rooms by the shader.
 */
export function addPanes(g: THREE.BufferGeometry): void {
  const position = g.getAttribute('position')
  const normal = g.getAttribute('normal')
  const index = g.getIndex()
  if (!index || !normal || g.getAttribute('aPane')) return
  const boss = Uint32Array.from({ length: position.count }, (_, i) => i)
  const find = (i: number): number => {
    while (boss[i] !== i) {
      boss[i] = boss[boss[i]]
      i = boss[i]
    }
    return i
  }
  for (let i = 0; i < index.count; i += 3) {
    const a = find(index.getX(i))
    boss[find(index.getX(i + 1))] = a
    boss[find(index.getX(i + 2))] = a
  }
  const groups = new Map<number, number[]>()
  for (let i = 0; i < position.count; i++) {
    const k = find(i)
    const group = groups.get(k)
    if (group) group.push(i)
    else groups.set(k, [i])
  }
  const pane = new Float32Array(position.count * 4)
  const seed = new Float32Array(position.count)
  for (const corners of groups.values()) {
    if (corners.length !== 4) continue
    const nx = normal.getX(corners[0])
    const nz = normal.getZ(corners[0])
    const flat = Math.hypot(nx, nz)
    if (flat < 0.9) continue
    const at = corners.map((i) => ({ i, along: (position.getX(i) * nz - position.getZ(i) * nx) / flat, y: position.getY(i) }))
    const alongs = at.map((c) => c.along)
    const heights = at.map((c) => c.y)
    const [a0, a1, y0, y1] = [Math.min(...alongs), Math.max(...alongs), Math.min(...heights), Math.max(...heights)]
    const w = (a1 - a0) / 2
    const h = (y1 - y0) / 2
    if (w < 0.1 || w > 3 || h < 0.1 || h > 3) continue
    const s = Math.sin(position.getX(corners[0]) * 12.9898 + y0 * 78.233 + position.getZ(corners[0]) * 37.719) * 43758.5453
    for (const c of at) {
      pane.set([c.along - (a0 + a1) / 2, c.y - (y0 + y1) / 2, w, h], c.i * 4)
      seed[c.i] = s - Math.floor(s)
    }
  }
  g.setAttribute('aPane', new THREE.BufferAttribute(pane, 4))
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
}

/** The pane at world position `p` on a wall facing `n`; cuts large sheets of glass into rooms */
const PANE_GLSL = /* glsl */ `
  float seedOf(vec3 c) { return fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void findPane(vec3 p, vec3 n, inout vec4 pane, inout float seed) {
    if (pane.z > 0.0) return;
    float a = p.x * n.z - p.z * n.x;
    vec2 cell = floor(vec2(a / 3.1, p.y / 3.2));
    pane = vec4(a - (cell.x + 0.5) * 3.1, p.y - (cell.y + 0.5) * 3.2, 1.5, 1.3);
    seed = seedOf(vec3(cell, floor(dot(p, n) * 0.25 + 0.31)));
  }
  /** Light in the room behind a pane, black where nobody is home. Shops stay open longer than houses go to bed. */
  vec3 roomLamp(float seed, float halfHeight) {
    float shop = step(1.15, halfHeight), kind = fract(seed * 37.0);
    vec3 tone = kind < 0.52 ? vec3(1.0, 0.66, 0.34) : kind < 0.82 ? vec3(1.0, 0.86, 0.64) : vec3(0.80, 0.93, 1.0);
    return mix(tone, vec3(0.96, 0.98, 1.0), shop * 0.55) * step(mix(0.58, 0.30, shop), seed) * (0.55 + 0.75 * fract(seed * 91.0));
  }`

/** Average glow of a window, for blurred reflections; gives `vec3 room` from `p` */
export const ROOM_FAR_GLSL = {
  head: PANE_GLSL,
  main: /* glsl */ `
    vec4 pane = vPane; float seed = vSeed;
    findPane(p, vec3(0.0, 0.0, 1.0), pane, seed);
    vec3 room = roomLamp(seed, pane.w) * 0.55;`,
}

/**
 * Looks through the pane into a room with walls, a ceiling lamp, furniture and curtains, traced from the eye.
 * Leaves `vec3 room` (light coming out) and `float bar` (1 on the window frame).
 */
export const ROOM_NEAR_GLSL = {
  head: /* glsl */ `
    ${PANE_GLSL}
    vec3 roomSeen(vec3 p, vec3 n, vec3 ray, vec4 pane, float seed, out float bar) {
      vec2 q = pane.xy, h = pane.zw;
      vec2 fine = vec2(fwidth(q.x), fwidth(q.y)) + 1e-4;
      // Frame, one upright and, on tall windows, a crossbar; thin things fade instead of flickering far away
      vec2 edge = h - abs(q);
      float frame = 1.0 - smoothstep(0.045, 0.045 + max(fine.x, fine.y), min(edge.x, edge.y));
      float post = 1.0 - smoothstep(0.022, 0.022 + fine.x, abs(q.x));
      float cross = (1.0 - smoothstep(0.018, 0.018 + fine.y, abs(q.y - h.y * 0.42))) * step(0.6, h.y);
      bar = max(frame, max(post, cross) * min(1.0, 0.05 / max(fine.x, fine.y)));
      vec3 lamp = roomLamp(seed, h.y);
      if (lamp.r <= 0.0) return vec3(0.0);
      // The room: a little wider than its window, floor below the sill
      float shop = step(1.15, h.y);
      vec3 lo = vec3(-h.x - 0.45 - 0.5 * fract(seed * 7.0), -h.y - mix(0.95, 0.12, shop), 0.0);
      vec3 hi = vec3(h.x + 0.45 + 0.5 * fract(seed * 13.0), h.y + mix(0.75, 0.5, shop), 2.6 + 2.2 * fract(seed * 23.0));
      vec3 d = vec3(ray.x * n.z - ray.z * n.x, ray.y, max(-dot(ray, n), 0.02));
      vec3 o = vec3(q, 0.0);
      vec3 safe = vec3(abs(d.x) < 1e-4 ? 1e-4 : d.x, abs(d.y) < 1e-4 ? 1e-4 : d.y, d.z);
      vec3 far = (mix(lo, hi, step(0.0, safe)) - o) / safe;
      float s = min(far.x, min(far.y, far.z));
      vec3 at = o + d * s;
      vec3 bulb = vec3((lo.x + hi.x) * 0.5, hi.y - 0.35, hi.z * 0.55);
      vec3 to = bulb - at; float r2 = dot(to, to);
      vec3 paint = mix(vec3(0.80, 0.74, 0.62), fract(seed * 53.0) < 0.5 ? vec3(0.62, 0.72, 0.66) : vec3(0.76, 0.66, 0.58), fract(seed * 29.0));
      vec3 side = s == far.z ? vec3(0.0, 0.0, -1.0) : s == far.x ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, -sign(d.y), 0.0);
      if (s == far.y) paint = d.y < 0.0 ? vec3(0.34, 0.27, 0.21) : vec3(0.86);
      if (s == far.z) {
        // A cupboard and a picture on the wall at the back
        float cup = mix(lo.x, hi.x, 0.15 + 0.5 * fract(seed * 61.0));
        if (abs(at.x - cup) < 0.55 && at.y < lo.y + 1.1 + 0.9 * fract(seed * 71.0)) paint = vec3(0.24, 0.15, 0.09);
        vec2 art = abs(vec2(at.x - cup - 1.3, at.y - lo.y - 1.75));
        if (art.x < 0.32 && art.y < 0.24) paint *= mix(vec3(0.4, 0.5, 0.6), vec3(0.9, 0.6, 0.4), fract(seed * 83.0));
      }
      float lit = 0.20 + 1.9 * max(dot(side, to) / sqrt(r2), 0.12) / (0.55 + r2);
      vec3 room = paint * lamp * lit;
      // The bulb itself
      vec3 ob = bulb - o; float near = dot(ob, d);
      room += lamp * 5.0 * smoothstep(0.17, 0.09, length(ob - d * near)) * step(near, s);
      // Curtains hang just behind the glass and glow with the light of the room
      float kind = fract(seed * 17.0), fold = 0.5 + 0.5 * sin(q.x * 42.0 + sin(q.y * 1.7 + seed * 40.0) * 0.8);
      float open = kind < 0.34 ? 0.0 : kind < 0.74 ? 0.34 + 0.3 * fract(seed * 43.0) : 1.0;
      float cloth = smoothstep(open * h.x - 0.02, open * h.x + 0.02, abs(q.x)) * (1.0 - shop) * step(open, 0.99);
      vec3 weave = mix(vec3(0.95, 0.80, 0.55), fract(seed * 97.0) < 0.5 ? vec3(0.85, 0.42, 0.30) : vec3(0.62, 0.72, 0.60), fract(seed * 101.0) * 0.8);
      vec3 hung = lamp * weave * (0.20 + 0.26 * fold * smoothstep(0.03, 0.008, fine.x)) * (0.75 + 0.35 * q.y / h.y);
      return mix(room, hung, cloth);
    }`,
  main: /* glsl */ `
    vec4 pane = vPane; float seed = vSeed;
    vec3 wall = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
    wall = normalize(vec3(wall.x, 0.0, wall.z) + vec3(0.0, 0.0, 1e-5));
    findPane(p, wall, pane, seed);
    float bar; vec3 room = roomSeen(p, wall, normalize(p - cameraPosition), pane, seed, bar);`,
}

export const PANE_VARYINGS = 'varying vec4 vPane; varying float vSeed;'
export const PANE_ATTRIBUTES = 'attribute vec4 aPane; attribute float aSeed;'
