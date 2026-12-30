import * as THREE from 'three'
import { AIR_GLSL } from './Hour'
import { planGlsl, type GroundPlan } from './GroundPlan'
import { BAKE_RANGE, photoTexture } from './PhotoAssets'
import { COMMON, lightUniforms } from './ScanTrees'

/** Height of one picture of the sheet in metres; it is twice as wide */
const TALL = 0.26

interface Lawn {
  /** Triangles of the grass, in world space */
  ground: THREE.BufferGeometry
  /** Whatever may lie on top of the grass: roads, paving, kerbs */
  cover: readonly THREE.BufferGeometry[]
  /** Places the visitor passes, x and z */
  path: readonly (readonly [number, number])[]
  /** Metres from the path at which the last tuft stands */
  reach: number
  /** Tufts per square metre right beside the path */
  dense: number
  /** Inside, the grass is mown */
  mown: (x: number, z: number) => boolean
  light: string
  plan: GroundPlan
}

const CELL = 4

/** Tells whether something lies on top of a point of the lawn */
function lidOver(cover: readonly THREE.BufferGeometry[]) {
  const cells = new Map<number, number[][]>()
  const keyOf = (i: number, j: number) => (i + 500) * 1000 + j + 500
  for (const g of cover) {
    const p = g.attributes.position
    const n = g.index ? g.index.count : p.count
    for (let i = 0; i < n; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => (g.index ? g.index.getX(i + k) : i + k))
      const t = [p.getX(a), p.getY(a), p.getZ(a), p.getX(b), p.getY(b), p.getZ(b), p.getX(c), p.getY(c), p.getZ(c)]
      if (Math.abs((t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2])) < 1e-6) continue
      const range = (k: number) => [Math.floor((Math.min(t[k], t[k + 3], t[k + 6]) - 0.1) / CELL), Math.floor((Math.max(t[k], t[k + 3], t[k + 6]) + 0.1) / CELL)]
      const [x0, x1] = range(0)
      const [z0, z1] = range(2)
      for (let u = x0; u <= x1; u++) for (let v = z0; v <= z1; v++) cells.set(keyOf(u, v), [...(cells.get(keyOf(u, v)) ?? []), t])
    }
  }
  return (x: number, y: number, z: number) =>
    (cells.get(keyOf(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []).some((t) => {
      const side = (i: number, j: number) => (t[j] - t[i]) * (z - t[i + 2]) - (t[j + 2] - t[i + 2]) * (x - t[i])
      const [d, e, f] = [side(0, 3), side(3, 6), side(6, 0)]
      return ((d >= 0 && e >= 0 && f >= 0) || (d <= 0 && e <= 0 && f <= 0)) && Math.max(t[1], t[4], t[7]) > y - 0.005
    })
}

/**
 * Tufts of grass where the visitor comes close to it. Each is one card that turns to the camera and shows blades
 * modelled one by one; the ground's own light map lights it, so shadows of trees run on across the blades.
 */
export function plantGrass({ ground, cover, path, reach, dense, mown, light, plan }: Lawn): THREE.Mesh {
  const p = ground.attributes.position
  const index = ground.index
  const corners = index ? index.count : p.count
  let seed = 4711
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  const away = (x: number, z: number) => {
    let best = Infinity
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i]
      const [bx, bz] = path[i + 1]
      const dx = bx - ax
      const dz = bz - az
      const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t))
    }
    return best
  }
  const covered = lidOver(cover)
  const place: number[] = []
  const look: number[] = []
  for (let i = 0; i < corners; i += 3) {
    const at = (k: number) => (index ? index.getX(i + k) : i + k)
    a.fromBufferAttribute(p, at(0))
    b.fromBufferAttribute(p, at(1)).sub(a)
    c.fromBufferAttribute(p, at(2)).sub(a)
    // Only what lies flat, not the sides of the plates
    const nx = b.y * c.z - b.z * c.y
    const ny = b.z * c.x - b.x * c.z
    const nz = b.x * c.y - b.y * c.x
    const twice = Math.hypot(nx, ny, nz)
    if (twice < 1e-4 || ny < twice * 0.7) continue
    const want = (twice / 2) * dense
    for (let k = Math.floor(want + rand()); k > 0; k--) {
      let u = rand()
      let v = rand()
      if (u + v > 1) {
        u = 1 - u
        v = 1 - v
      }
      const x = a.x + b.x * u + c.x * v
      const z = a.z + b.z * u + c.z * v
      const far = away(x, z) / reach
      if (far > 1 || rand() > (1 - far) * (1 - far) + 0.04) continue
      if (covered(x, a.y + b.y * u + c.y * v, z)) continue
      const short = mown(x, z) || rand() < 0.22
      place.push(x, a.y + b.y * u + c.y * v - 0.008, z, (short ? 0.85 + rand() * 0.45 : 0.7 + rand() * rand() * 1.1) * (1 + far * 0.35))
      look.push(Math.floor(rand() * 4) + (short ? 0 : 4), rand(), rand())
    }
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(new Float32Array(place), 4))
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 3))
  g.instanceCount = place.length / 4
  const m = new THREE.ShaderMaterial({
    name: 'rumput',
    uniforms: {
      ...lightUniforms(),
      tLeaf: { value: photoTexture('/textures/pohon/rumput_lembar.webp', true, false, 4) },
      tLight: { value: photoTexture(light, true, false, 4) },
      uReach: { value: reach },
      ...(plan.plot && { uStands: plan.plot.stands }),
    },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace; attribute vec3 aLook;
      uniform sampler2D tLight; uniform float uWind, uReach; uniform vec3 uSunDir, uSunLight, uSkyLight;
      varying vec2 vTex; varying vec3 vRay, vLight, vTint;
      ${planGlsl(plan)}
      void main() {
        vec3 to = cameraPosition - aPlace.xyz; float d = length(to.xz);
        // Tufts sink into the lawn where they would be thinner than a pixel
        float keep = 1.0 - smoothstep(uReach * 0.62, uReach, d * (0.8 + 0.4 * aLook.y));
        float turn = (aLook.y - 0.5) * 1.5, c = cos(turn), s = sin(turn);
        vec2 side = vec2(to.z, -to.x) / max(d, 1e-3); side = mat2(c, s, -s, c) * side;
        float tall = ${TALL.toFixed(2)} * aPlace.w * keep;
        vec3 w = aPlace.xyz + vec3(side.x, 0.0, side.y) * position.x * ${TALL.toFixed(2)} * aPlace.w + vec3(0.0, tall * position.y, 0.0);
        float gust = sin(uWind * 1.6 + aPlace.x * 0.42 + aPlace.z * 0.31) * 0.6 + sin(uWind * 3.7 + aPlace.x * 1.9 + aLook.y * 6.0) * 0.4;
        w.xz += vec2(0.8, 0.5) * gust * position.y * position.y * tall * (aLook.x > 3.5 ? 0.16 : 0.07);
        // Four rows of two pictures: the mown ones at the bottom of the sheet
        float row = floor(aLook.x * 0.5), col = mod(aLook.x, 2.0);
        vTex = vec2((col + 0.5 + position.x * 0.496) * 0.5, 1.0 - (row + 0.004 + position.y * 0.990) * 0.25);
        vec3 baked = planLight(tLight, aPlace.xz) * ${BAKE_RANGE.toFixed(2)};
        // Upright blades take the low sun full on where it reaches the ground at all, and glow against it
        float lit = clamp((baked.r - uSkyLight.r * 0.75) / (uSunLight.r * uSunDir.y), 0.0, 1.0);
        float against = max(dot(-normalize(vec3(to.x, 0.0, to.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
        vLight = baked * 0.95 + uSunLight * lit * (0.22 + 0.45 * against * against) * vec3(1.0, 1.04, 0.72);
        vTint = (0.80 + 0.42 * aLook.z) * vec3(0.94 + 0.22 * aLook.y, 1.0, 0.92);
        vRay = w - cameraPosition;
        gl_Position = keep <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tLeaf;
      varying vec2 vTex; varying vec3 vRay, vLight, vTint;
      #include <common>
      ${AIR_GLSL}
      ${COMMON}
      void main() {
        vec4 t = texture2D(tLeaf, vTex);
        float a = cover(t.a, vTex * vec2(textureSize(tLeaf, 0)), 0.40);
        if (a < 0.04) discard;
        gl_FragColor = vec4(throughAir(t.rgb * vTint * vLight, vRay), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  m.alphaToCoverage = true
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.name = 'rumput'
  return mesh
}
