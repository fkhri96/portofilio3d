import * as THREE from 'three'
import { hour } from '../../world/Hour'
import { BAKE_RANGE, photoTexture } from '../../world/PhotoAssets'

/** Written by blender/skrip/sirkuit.py in the axes of the Boyolali file: x east, y north, 3 m for every millimetre */
export interface BoardData {
  /** `[width, phase, 1 for the bus, x0, y0, x1, y1, ...]` */
  jalur: number[][]
  /** `[x, y, radius]` */
  via: [number, number, number][]
  /** `[x, y, z, colour]` */
  lampu: [number, number, number, 'biru' | 'amber' | 'putih'][]
}

/** The board on the ground of Boyolali, metres */
const BOARD = { west: -190, south: -540, width: 420, depth: 490 }

/** The main arch of the gate, which is the way out: its plane, middle, half width, straight sides and the rise above them */
export const ARCH = { z: 82, x: 21.25, half: 4.45, straight: 6.6, rise: 2.8 }

export const ARCH_GLSL = /* glsl */ `
  const float GATE_Z = ${ARCH.z.toFixed(1)};
  const vec3 ARCH = vec3(${ARCH.x.toFixed(2)}, ${ARCH.half.toFixed(2)}, ${ARCH.straight.toFixed(2)});
  /** Metres from the opening to a point (x, height) on the plane of the gate, negative inside */
  float archDistance(vec2 p) {
    float x = abs(p.x - ARCH.x);
    return p.y > ARCH.z ? length(vec2(x, (p.y - ARCH.z) * ${(ARCH.half / ARCH.rise).toFixed(3)})) - ARCH.y : x - ARCH.y;
  }`

export const boardUniforms = {
  uTime: { value: 0 },
  /** Light that falls out of the arch onto the board, 0 to 1 */
  uDaylight: { value: 0 },
}

const lightmap = () => photoTexture('/textures/sirkuit/lm_papan.webp', true, false, 4)

const HERE = 'cameraPosition + (-vViewPosition) * mat3(viewMatrix)'

/**
 * Light from the Cycles bake. Bare metal has no colour of its own to light, so it keeps its reflections and only loses
 * them where hardly any light gets to. `ground` surfaces also mirror the bright arch at the end of the board.
 */
export function boardLight(m: THREE.MeshStandardMaterial, source: 'vertex' | 'map' | number, ground = false): THREE.MeshStandardMaterial {
  if (source === 'map') m.lightMap = lightmap()
  m.vertexColors = source === 'vertex'
  const baked =
    source === 'vertex'
      ? `vColor.rgb * ${BAKE_RANGE.toFixed(2)}`
      : source === 'map'
        ? `texture2D(lightMap, vLightMapUv).rgb * ${BAKE_RANGE.toFixed(2)}`
        : `vec3(${source.toFixed(3)})`
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '').replace(
      '#include <lights_fragment_end>',
      /* glsl */ `#include <lights_fragment_end>
      {
        vec3 bakedLight = ${baked};
        float lit = smoothstep(0.02, 0.75, max(bakedLight.r, max(bakedLight.g, bakedLight.b)));
        reflectedLight.directDiffuse = vec3(0.0);
        reflectedLight.indirectDiffuse = bakedLight * material.diffuseColor;
        reflectedLight.directSpecular *= lit;
        reflectedLight.indirectSpecular *= mix(0.18, 1.0, lit);
      }`,
    )
    if (!ground) return
    shader.uniforms.uDaylight = boardUniforms.uDaylight
    shader.fragmentShader = `uniform float uDaylight;\n${ARCH_GLSL}\n${shader.fragmentShader}`.replace(
      '#include <opaque_fragment>',
      /* glsl */ `
      if (uDaylight > 0.0) {
        vec3 at = ${HERE};
        vec3 ray = normalize(at - cameraPosition);
        vec3 up = vec3(ray.x, -ray.y, ray.z);
        float away = (GATE_Z - at.z) / min(up.z, -0.02);
        if (at.z > GATE_Z) {
          // The satin mask spreads the picture of the arch the more, the further away it stands
          float blur = 0.3 + 0.2 * away;
          float seen = 1.0 - smoothstep(-blur, blur, archDistance((at + up * away).xy));
          float share = 26.0 / (26.0 + blur * blur * 2.2);
          float grazing = 0.05 + 0.75 * pow(1.0 - clamp(-ray.y, 0.0, 1.0), 5.0);
          float near = 52.0 / (52.0 + dot(at - vec3(ARCH.x, 0.0, GATE_Z), at - vec3(ARCH.x, 0.0, GATE_Z)));
          outgoingLight += vec3(1.5, 1.2, 0.8) * uDaylight * (seen * share * grazing * 1.7 + near * (diffuseColor.rgb * 6.0 + 0.05));
        }
      }
      #include <opaque_fragment>`,
    )
  }
  m.customProgramCacheKey = () => `papan:${source}:${ground}`
  return m
}

/** Lightmap coordinates of a point given in the file's axes */
const mapUv = (x: number, y: number): [number, number] => [(x - BOARD.west) / BOARD.width, (y - BOARD.south) / BOARD.depth]

/** The bare board with its solder mask */
export function createBoard(): THREE.Mesh {
  const { west, south, width, depth } = BOARD
  const g = new THREE.PlaneGeometry(width, depth)
  g.rotateX(-Math.PI / 2)
  g.translate(west + width / 2, 0, -(south + depth / 2))
  const p = g.getAttribute('position')
  const uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) uv.setXY(i, ...mapUv(p.getX(i), -p.getZ(i)))
  const m = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0 })
  m.color.setRGB(0.0085, 0.0135, 0.026)
  boardLight(m, 'map', true)
  return new THREE.Mesh(g, m)
}

/** The copper lines under the mask, with charge running along them towards the gate */
export function createTraces(rows: number[][]): THREE.Mesh {
  const position: number[] = []
  const uv: number[] = []
  const flow: number[] = []
  const index: number[] = []
  for (const [w, phase, bus, ...flat] of rows) {
    const pts: [number, number][] = []
    for (let i = 0; i < flat.length; i += 2) {
      const last = pts[pts.length - 1]
      if (!last || Math.hypot(flat[i] - last[0], flat[i + 1] - last[1]) > 0.01) pts.push([flat[i], flat[i + 1]])
    }
    if (pts.length < 2) continue
    const dir = pts.slice(1).map(([x, y], i) => {
      const dx = x - pts[i][0]
      const dy = y - pts[i][1]
      const l = Math.hypot(dx, dy)
      return [dx / l, dy / l, l] as const
    })
    let run = 0
    const base = position.length / 3
    pts.forEach(([x, y], i) => {
      const a = dir[Math.max(0, i - 1)]
      const b = dir[Math.min(dir.length - 1, i)]
      if (i) run += dir[i - 1][2]
      // Mitred corner: both sides meet on the bisector
      let nx = a[1] + b[1]
      let ny = -a[0] - b[0]
      const l = Math.hypot(nx, ny)
      nx /= l
      ny /= l
      const half = w / 2 / Math.max(0.3, nx * a[1] - ny * a[0])
      for (const side of [-1, 1]) {
        const px = x + nx * half * side
        const py = y + ny * half * side
        position.push(px, 0.03, -py)
        uv.push(...mapUv(px, py))
        flow.push(run, phase, bus)
      }
      if (i) index.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2 - 2, base + i * 2 + 1, base + i * 2)
    })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(position.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3))
  g.setIndex(index)

  const m = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
  m.color.setRGB(0.03, 0.052, 0.115)
  boardLight(m, 'map', true)
  const base = m.onBeforeCompile
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uTime = boardUniforms.uTime
    shader.vertexShader = `attribute vec3 aFlow; varying vec3 vFlow;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;')
    shader.fragmentShader = `uniform float uTime; varying vec3 vFlow;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `#include <emissivemap_fragment>
      {
        float bus = vFlow.z;
        float gap = mix(74.0, 128.0, bus);
        float at = fract((vFlow.x - uTime * mix(17.0, 46.0, bus)) / gap + vFlow.y * 7.0);
        // A sharp front with a long fading trail
        float charge = exp((at - 1.0) * mix(20.0, 13.0, bus)) * smoothstep(1.0, 0.985, at);
        charge *= mix(step(0.5, fract(vFlow.y * 13.7)) * 0.55, 1.0, bus);
        totalEmissiveRadiance += vec3(0.30, 0.62, 1.55) * charge * 1.5 + vec3(0.004, 0.009, 0.024) * (0.5 + bus);
      }`,
    )
  }
  m.customProgramCacheKey = () => `${key}|jalur`
  return new THREE.Mesh(g, m)
}

/** Gold rings where a line dives to the other side of the board */
export function createVias(rows: [number, number, number][]): THREE.Object3D {
  const ring = new THREE.RingGeometry(0.46, 1, 14, 1).rotateX(-Math.PI / 2)
  const hole = new THREE.CircleGeometry(0.47, 10).rotateX(-Math.PI / 2)
  const gold = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 1 })
  gold.color.setRGB(1, 0.71, 0.31)
  const dark = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  dark.color.setRGB(0.001, 0.001, 0.002)
  const group = new THREE.Group()
  const place = new THREE.Matrix4()
  for (const [geometry, material, y] of [
    [ring, boardLight(gold, 0.5), 0.045],
    [hole, boardLight(dark, 0.3), 0.047],
  ] as const) {
    const mesh = new THREE.InstancedMesh(geometry, material, rows.length)
    rows.forEach(([x, north, r], i) => mesh.setMatrixAt(i, place.makeScale(r, 1, r).setPosition(x, y, -north)))
    mesh.frustumCulled = false
    group.add(mesh)
  }
  return group
}

/** What the parts mirror: the lamps the board was lit with in Blender, as glowing panels */
export function createStudio(): THREE.Scene {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color().setRGB(0.35, 0.55, 1).multiplyScalar(0.012)
  const at = (p: readonly [number, number, number]) => new THREE.Vector3(p[0], p[2], -p[1])
  const panel = (from: [number, number, number], to: [number, number, number], w: number, h: number, c: [number, number, number], watt: number) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false })
    material.color.setRGB(...c).multiplyScalar(watt / (Math.PI * w * h))
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
    mesh.position.copy(at(from))
    mesh.lookAt(at(to))
    scene.add(mesh)
  }
  panel([21, -20, 24], [21, -260, 0], 150, 44, [1, 0.74, 0.48], 5.2e4)
  panel([-190, -330, 210], [20, -300, 0], 190, 260, [0.42, 0.62, 1], 1.9e6)
  panel([160, -560, 120], [40, -330, 0], 160, 70, [0.3, 0.48, 1], 4.5e5)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ toneMapped: false }))
  floor.material.color.setRGB(0.012, 0.018, 0.034)
  floor.position.set(20, -1, 300)
  scene.add(floor)
  return scene
}

/** Air inside the case: nearly black, a little warmer where the gate stands */
export const INSIDE = {
  sunDir: new THREE.Vector3(-0.02, 0.05, -1).normalize(),
  sun: [1, 0.64, 0.34],
  sky: [0.05, 0.08, 0.14],
  ground: [0.02, 0.03, 0.05],
  air: { color: [0.0075, 0.0135, 0.031], glow: [0.011, 0.0065, 0.0015], clear: 460 },
} as const

/** Shared by everything on the board */
export const air = { uAirColor: hour.uAirColor, uAirGlow: hour.uAirGlow, uSunDir: hour.uSunDir, uAirK: hour.uAirK }
