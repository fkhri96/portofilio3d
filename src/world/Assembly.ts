import * as THREE from 'three'
import { FLIGHT } from '../film/buildStages'
import type { Band, LineJob, LineResult, PieceJob, PieceResult } from './cut.worker'


let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, (r: PieceResult & LineResult) => void>()

type Job = Omit<PieceJob, 'id' | 'position' | 'index'> | Omit<LineJob, 'id' | 'position' | 'index'>

function ask(source: THREE.BufferGeometry, job: Job): Promise<PieceResult & LineResult> {
  if (!worker) {
    worker = new Worker(new URL('./cut.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<PieceResult & LineResult>) => {
      waiting.get(data.id)?.(data)
      waiting.delete(data.id)
    }
  }
  const src = source.attributes.position as THREE.BufferAttribute
  const position = new Float32Array(src.count * 3)
  for (let i = 0; i < src.count; i++) position.set([src.getX(i), src.getY(i), src.getZ(i)], i * 3)
  const index = source.index ? Uint32Array.from(source.index.array) : Uint32Array.from({ length: src.count }, (_, i) => i)
  const id = nextId++
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    worker!.postMessage({ ...job, id, position, index }, [position.buffer, index.buffer])
  })
}

/** The same surface cut into pieces that each know where and when they land */
export async function cutIntoPieces(source: THREE.BufferGeometry, cell: [number, number], bands: Band[], rise?: [number, number]): Promise<THREE.BufferGeometry> {
  const { source: from, weight, pivot, time } = await ask(source, { kind: 'pieces', cell, bands, rise })
  const count = pivot.length / 3
  const g = new THREE.BufferGeometry()
  for (const [name, attr] of Object.entries(source.attributes)) {
    const a = attr as THREE.BufferAttribute
    const size = a.itemSize
    const old = a.array
    const now = new (old.constructor as new (n: number) => typeof old)(count * size)
    for (let i = 0; i < count; i++) {
      const [v0, v1, v2] = [from[i * 3] * size, from[i * 3 + 1] * size, from[i * 3 + 2] * size]
      const [w0, w1, w2] = [weight[i * 3], weight[i * 3 + 1], weight[i * 3 + 2]]
      for (let k = 0; k < size; k++) now[i * size + k] = old[v0 + k] * w0 + old[v1 + k] * w1 + old[v2 + k] * w2
    }
    g.setAttribute(name, new THREE.BufferAttribute(now, size, a.normalized))
  }
  g.setAttribute('aPivot', new THREE.BufferAttribute(pivot, 3))
  g.setAttribute('aTime', new THREE.BufferAttribute(time, 2))
  return g
}

export interface AssemblyUniforms {
  uBuild: { value: number }
  uCentre: { value: THREE.Vector2 }
  uReach: { value: number }
}

/** Colour of a part that has not yet taken on its real material */
const FRESH = 'vec3(0.215, 0.345, 0.80)'

/**
 * Lets a finished material arrive piece by piece: parts drift in as pale blue blanks, lock into place and turn
 * into the real surface. `core` draws the structural wall behind the cladding instead.
 */
export function assemble(m: THREE.MeshStandardMaterial, uniforms: AssemblyUniforms, core?: 'bata' | 'semen'): THREE.MeshStandardMaterial {
  const base = m.onBeforeCompile
  const baseKey = m.customProgramCacheKey()
  m.side = THREE.DoubleSide
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = `
      attribute vec3 aPivot; attribute vec2 aTime;
      uniform float uBuild, uReach; uniform vec2 uCentre;
      varying float vFresh; varying vec3 vSite; varying vec3 vFace;
      ${shader.vertexShader}`
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `#include <beginnormal_vertex>
        float move = clamp((uBuild - aTime.x) / ${FLIGHT.toFixed(3)}, 0.0, 1.0);
        float away = pow(1.0 - move, 2.6);
        vFresh = 1.0 - smoothstep(0.018, 0.052, uBuild - aTime.x - ${FLIGHT.toFixed(3)});
        vSite = position; vFace = objectNormal;
        float turnA = away * (aTime.y - 0.5) * 3.2, turnB = away * (fract(aTime.y * 7.3) - 0.5) * 2.4;
        mat3 spin = mat3(cos(turnA), 0.0, -sin(turnA), 0.0, 1.0, 0.0, sin(turnA), 0.0, cos(turnA))
          * mat3(1.0, 0.0, 0.0, 0.0, cos(turnB), sin(turnB), 0.0, -sin(turnB), cos(turnB));
        vec3 inset = ${core ? 'objectNormal * 0.075' : 'vec3(0.0)'};
        objectNormal = spin * objectNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        transformed -= inset;
        if (move < 1.0) {
          vec2 side = aPivot.xz - uCentre + (vec2(fract(aTime.y * 13.7), fract(aTime.y * 29.1)) - 0.5) * 5.0;
          side /= max(length(side), 0.6);
          vec3 drift = vec3(side.x * (1.4 + 2.6 * fract(aTime.y * 3.7)), (fract(aTime.y * 5.1) - 0.28) * 3.4, side.y * (1.4 + 2.6 * fract(aTime.y * 11.3)));
          transformed = aPivot + spin * (transformed - aPivot) * smoothstep(0.0, 0.16, move) + drift * away * uReach;
        }`,
      )
    shader.fragmentShader = `varying float vFresh; varying vec3 vSite; varying vec3 vFace;\n${shader.fragmentShader}`
      .replace(
        '#include <color_fragment>',
        /* glsl */ `${
          core
            ? `{
          vec3 n = abs(vFace);
          vec2 q = n.y > 0.7 ? vSite.xz : vec2(n.x > n.z ? vSite.z : vSite.x, vSite.y);
          ${
            core === 'bata'
              ? `vec2 b = q / vec2(0.46, 0.15); b.x += step(1.0, mod(b.y, 2.0)) * 0.5;
          vec2 px = fwidth(b); vec2 j = smoothstep(vec2(0.0), vec2(0.07, 0.16) + px, min(fract(b), 1.0 - fract(b)));
          float each = fract(sin(dot(floor(b), vec2(12.99, 78.23))) * 43758.5);
          vec3 brick = mix(vec3(0.115, 0.066, 0.050), vec3(0.060, 0.043, 0.040), each);
          diffuseColor.rgb = mix(brick * 0.95, mix(vec3(0.15, 0.135, 0.12), brick, min(j.x, j.y)), smoothstep(1.2, 0.3, max(px.x, px.y)));`
              : `float e = fract(sin(dot(floor(q / vec2(1.1, 0.8)), vec2(41.3, 17.7))) * 9143.7);
          diffuseColor.rgb = vec3(0.255, 0.245, 0.228) * (0.86 + 0.24 * e);`
          }
        }`
            : ''
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, ${FRESH}, vFresh);
        #include <color_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ${FRESH} * (0.34 * vFresh);`,
      )
  }
  m.customProgramCacheKey = () => `${baseKey}|rakit:${core ?? ''}`
  return m
}

/** Working drawing of a building: outlines that draw themselves from the ground up before anything is built */
export async function workingDrawing(
  sources: { geometry: THREE.BufferGeometry; mode: 'edges' | 'contour'; step: number }[],
  uniforms: AssemblyUniforms,
): Promise<THREE.LineSegments> {
  const parts = await Promise.all(sources.map((s) => ask(s.geometry, { kind: 'lines', mode: s.mode, step: s.step }).then((r) => r.lines)))
  const box = new THREE.Box3()
  const v = new THREE.Vector3()
  for (const p of parts) for (let i = 0; i < p.length; i += 3) box.expandByPoint(v.set(p[i], p[i + 1], p[i + 2]))
  parts.push(new Float32Array(draftingMarks(box)))

  const total = parts.reduce((n, p) => n + p.length, 0)
  const own = new Float32Array(total)
  const from = new Float32Array(total)
  const order = new Float32Array(total / 3)
  const high = Math.max(0.1, box.max.y - box.min.y)
  let at = 0
  parts.forEach((p, k) => {
    const marks = k === parts.length - 1
    for (let i = 0; i < p.length; i += 6) {
      const seed = ((at / 6) * 0.6180339887) % 1
      const o = marks ? seed * 0.25 : Math.min(1, ((Math.min(p[i + 1], p[i + 4]) - box.min.y) / high) * 0.72 + seed * 0.28)
      own.set(p.subarray(i, i + 6), at)
      from.set(p.subarray(i, i + 3), at)
      from.set(p.subarray(i, i + 3), at + 3)
      order[at / 3] = order[at / 3 + 1] = o
      at += 6
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(own, 3))
  g.setAttribute('aFrom', new THREE.BufferAttribute(from, 3))
  g.setAttribute('aOrder', new THREE.BufferAttribute(order, 1))
  const m = new THREE.ShaderMaterial({
    name: 'gambar_kerja',
    uniforms: { ...uniforms } as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 aFrom; attribute float aOrder; uniform float uBuild; varying float vA;
      void main() {
        float g = clamp((uBuild / 0.17 - aOrder * 0.82) / 0.18, 0.0, 1.0);
        vA = step(0.001, g) * (1.0 - smoothstep(0.0, 0.10, uBuild - 0.44 - aOrder * 0.44));
        vec4 p = modelViewMatrix * vec4(mix(aFrom, position, g), 1.0);
        gl_Position = projectionMatrix * p;
        // Lines on a surface sit just in front of it
        gl_Position.z -= 0.00045 * gl_Position.w;
        vA *= 1.0 - smoothstep(60.0, 260.0, -p.z) * 0.55;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        if (vA < 0.01) discard;
        gl_FragColor = vec4(0.70, 0.81, 1.0, vA * 0.62);
      }`,
  })
  const drawing = new THREE.LineSegments(g, m)
  drawing.frustumCulled = false
  drawing.renderOrder = 3
  return drawing
}

/** Setting-out lines on the ground and a height staff beside the building */
function draftingMarks(box: THREE.Box3): number[] {
  const out: number[] = []
  const { min, max } = box
  const y = min.y + 0.06
  const over = Math.max(1.2, (max.x - min.x) * 0.12)
  for (const z of [min.z, max.z]) out.push(min.x - over, y, z, max.x + over, y, z)
  for (const x of [min.x, max.x]) out.push(x, y, min.z - over, x, y, max.z + over)
  const cx = (min.x + max.x) / 2
  const cz = (min.z + max.z) / 2
  out.push(min.x - over, y, cz, max.x + over, y, cz, cx, y, min.z - over, cx, y, max.z + over)
  const sx = max.x + over
  const sz = max.z + over * 0.4
  const top = max.y + 1.5
  for (let h = min.y; h < top; h += 2) {
    out.push(sx, h, sz, sx, Math.min(top, h + 2), sz)
    out.push(sx - 0.3, h, sz, sx + 0.3, h, sz)
  }
  return out
}
