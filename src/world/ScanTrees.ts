import * as THREE from 'three'
import { AIR_GLSL, hour, LEAF_GLSL } from './Hour'
import { PARK_GLSL, park } from './Park'
import { gltfLoader, photoTexture } from './PhotoAssets'

/**
 * Trees scanned from life (Poly Haven, CC0). Up close they are leaf sprays photographed from the scan, hung on its
 * thinned-out wood. Further away each one is a single card that shows the scan from the nearest of 64 directions,
 * lit in the shader, so a whole rainforest costs a few draw calls.
 */
export const SPECIES = ['beringin', 'rimba', 'kota', 'semak', 'flamboyan'] as const
export type Species = (typeof SPECIES)[number]

/** Numbers per plant: x, y, z, turn, scale, share of the sun, share of the sky */
export const PLANT = 7

interface Scan {
  /** Uses the scan of another species */
  as?: 'beringin' | 'rimba' | 'kota' | 'semak'
  /** Colour of the flowers at the ends of the branches */
  bloom?: readonly [number, number, number]
  /** Half the side of one picture and the point it is centred on, in scan units (three.js axes) */
  half: number
  centre: readonly [number, number, number]
  /** Metres at scale 1 beyond which the card takes over, and how many real ones may stand at once */
  near: number
  most: number
  tone: readonly [number, number, number]
  wood: readonly string[]
}

const SCANS: Record<Species, Scan> = {
  beringin: { half: 2.919, centre: [0.05, 2.856, -0.05], near: 40, most: 34, tone: [0.74, 1.0, 0.92], wood: ['kulit_beringin', 'ranting'] },
  rimba: { half: 2.664, centre: [0.07, 2.125, 0.932], near: 40, most: 34, tone: [0.68, 0.98, 0.9], wood: ['kulit_rimba', 'ranting'] },
  kota: { half: 2.561, centre: [0.145, 2.383, 0.781], near: 40, most: 30, tone: [0.92, 1.02, 0.86], wood: ['ranting_kota', 'kulit_kota'] },
  semak: { half: 1.291, centre: [0.039, 1.169, 0.144], near: 17, most: 80, tone: [0.62, 0.86, 0.62], wood: ['ranting'] },
  // The scanned jacaranda has the shape and the feathered leaves of a flamboyant tree
  flamboyan: { as: 'kota', bloom: [0.4, 0.072, 0.03], half: 2.561, centre: [0.145, 2.383, 0.781], near: 40, most: 4, tone: [0.92, 1.02, 0.8], wood: ['ranting_kota', 'kulit_kota'] },
}
const pictureOf = (s: Species) => SCANS[s].as ?? s

/** Pictures per side of a sheet */
const VIEWS = 8

const wind = { value: 0 }
/** Plants that reach over this line across z are left out: a wall stands there, and it would cut them open */
const wallAt = { value: 1e9 }
const near: Record<Species, { value: number }> = {
  beringin: { value: SCANS.beringin.near },
  rimba: { value: SCANS.rimba.near },
  kota: { value: SCANS.kota.near },
  semak: { value: SCANS.semak.near },
  flamboyan: { value: SCANS.flamboyan.near },
}

export const COMMON = /* glsl */ `
  float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  /** Share of a pixel a fading plant still covers: four steps of the antialiasing, with noise only between them */
  float partOf(float fade) { return clamp(floor(fade * 4.0 + grain(gl_FragCoord.xy)) * 0.25, 0.0, 1.0); }
  /** Coverage that stays the same however small the picture gets, with a one-pixel edge */
  float cover(float a, vec2 texel, float cut) {
    float mip = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
    a *= 1.0 + mip * 0.26;
    return clamp((a - cut) / max(fwidth(a), 0.02) + 0.5, 0.0, 1.0);
  }
  /** Every plant leans a little to yellow or blue, and to light or dark */
  vec3 tintOf(vec2 t) { return (0.80 + 0.42 * t.x) * vec3(0.88 + 0.30 * t.y, 1.0, 1.10 - 0.34 * t.y); }`

/** Flowers sit in clusters where the crown is open; `at` runs over the picture, `own` differs from spray to spray */
const bloomGlsl = (species: Species) => {
  const colour = SCANS[species].bloom
  if (!colour) return ''
  return /* glsl */ `
  float spot(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 h = fract(sin(vec4(dot(i, vec2(12.9, 78.2)), dot(i + vec2(1, 0), vec2(12.9, 78.2)), dot(i + vec2(0, 1), vec2(12.9, 78.2)), dot(i + 1.0, vec2(12.9, 78.2)))) * 43758.5); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
  vec3 flowers(vec3 leaf, vec2 at, float own, float open) {
    float where = spot(at * 11.0) * 0.6 + spot(at * 31.0) * 0.4;
    float full = smoothstep(0.50, 0.62, where + 0.34 * (open - 0.55) + 0.30 * (own - 0.5));
    float light = 0.45 + 0.55 * clamp(leaf.g / 0.12, 0.0, 1.6);
    return mix(leaf, vec3(${colour.map((v) => v.toFixed(3)).join(', ')}) * mix(vec3(1.0), vec3(1.12, 1.9, 1.1), spot(at * 7.0 + 3.0)) * light, full * 0.92);
  }`
}

/** Light of the lamps around each plant: from the town all night, from the park once it is on; crowns catch it from below */
const LAMP_VERTEX = /* glsl */ `
  #ifdef LAMPS
    attribute vec3 aTown, aPark; varying vec3 vLamp;
    ${PARK_GLSL}
    vec3 lampsAt(vec2 foot, float high) { return (aTown + aPark * parkOn(foot)) * mix(1.55, 0.50, clamp(high, 0.0, 1.0)); }
  #endif`
const LAMP_FRAGMENT = /* glsl */ `
  #ifdef LAMPS
    varying vec3 vLamp;
    vec3 lampLight(vec3 n, float open) { return vLamp * (0.30 + 0.70 * open) * (0.80 - 0.35 * n.y); }
  #else
    vec3 lampLight(vec3 n, float open) { return vec3(0.0); }
  #endif`

export const lightUniforms = () => ({
  uPark: park,
  uSunDir: hour.uSunDir,
  uSunLight: hour.uSunLight,
  uSkyLight: hour.uSkyLight,
  uGroundLight: hour.uGroundLight,
  uAirColor: hour.uAirColor,
  uAirGlow: hour.uAirGlow,
  uAirK: hour.uAirK,
  uWind: wind,
})

const NEAR_VERTEX = /* glsl */ `
  ${LAMP_VERTEX}
  attribute vec4 aInfo; uniform float uWind, uNear, uTall;
  varying vec2 vTex; varying vec3 vN, vRay, vLeaf; varying vec4 vInfo; varying float vFade;
  void main() {
    vec3 p = position;
    float phase = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
    vLeaf = color.rgb;
    p.x += sin(uWind * 1.1 + phase) * 0.010 * p.y + sin(uWind * 2.9 + vLeaf.g * 40.0) * 0.008 * vLeaf.b;
    p.z += cos(uWind * 0.9 + phase) * 0.008 * p.y + cos(uWind * 2.5 + vLeaf.g * 31.0) * 0.008 * vLeaf.b;
    vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
    vN = normalize(mat3(instanceMatrix) * normal);
    #ifdef LAMPS
      vLamp = lampsAt(instanceMatrix[3].xz, p.y / (uTall * 1.8));
    #endif
    vRay = w.xyz - cameraPosition;
    vTex = uv; vInfo = aInfo;
    float s = length(instanceMatrix[1].xyz);
    // The real tree fades in over its card before the card goes, so a crown never turns see-through
    vFade = 1.0 - smoothstep(uNear * 0.90, uNear, distance(instanceMatrix[3].xyz + vec3(0.0, uTall * s, 0.0), cameraPosition));
    gl_Position = projectionMatrix * viewMatrix * w;
  }`

function sprayMaterial(species: Species): THREE.ShaderMaterial {
  const scan = SCANS[species]
  const m = new THREE.ShaderMaterial({
    name: `daun_${species}`,
    uniforms: {
      ...lightUniforms(),
      uNear: near[species],
      uTall: { value: scan.centre[1] },
      tLeaf: { value: photoTexture(`/textures/pohon/${pictureOf(species)}_lembar.webp`, true, false, 4) },
      uTone: { value: new THREE.Vector3(...scan.tone) },
    },
    vertexColors: true,
    side: THREE.DoubleSide,
    vertexShader: NEAR_VERTEX,
    fragmentShader: /* glsl */ `
      uniform sampler2D tLeaf; uniform vec3 uTone;
      varying vec2 vTex; varying vec3 vN, vRay, vLeaf; varying vec4 vInfo; varying float vFade;
      #include <common>
      ${AIR_GLSL}
      ${LEAF_GLSL}
      ${COMMON}
      ${bloomGlsl(species)}
      ${LAMP_FRAGMENT}
      void main() {
        vec4 t = texture2D(tLeaf, vTex);
        float a = cover(t.a, vTex * vec2(textureSize(tLeaf, 0)), 0.42);
        #ifdef HALUS
          a *= partOf(vFade);
        #else
          if (vFade < 1.0 && grain(gl_FragCoord.xy) >= vFade) discard;
        #endif
        if (a < 0.03) discard;
        vec3 eye = -normalize(vRay);
        vec3 c = t.rgb * uTone * tintOf(vInfo.xy) * (0.82 + 0.36 * vLeaf.g);
        ${scan.bloom ? 'c = flowers(c, vTex * 4.0, vLeaf.g, vLeaf.r);' : ''}
        vec3 n = normalize(vN);
        vec3 lamps = lampLight(n, vLeaf.r);
        c = c * (leafLight(n, eye, vLeaf.r, vInfo.zw) + lamps) + lamps * 0.045 * vLeaf.r;
        gl_FragColor = vec4(throughAir(c, vRay), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  m.alphaToCoverage = true
  return m
}

function woodMaterial(species: Species, texture: string): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: `kayu_${species}`,
    uniforms: {
      ...lightUniforms(),
      uNear: near[species],
      uTall: { value: SCANS[species].centre[1] },
      tBark: { value: photoTexture(`/textures/pohon/${texture}.webp`, true) },
    },
    vertexColors: true,
    vertexShader: NEAR_VERTEX.replace('vLeaf = color.rgb;', 'vLeaf = vec3(1.0, 0.5, 0.0);'),
    fragmentShader: /* glsl */ `
      uniform sampler2D tBark;
      varying vec2 vTex; varying vec3 vN, vRay, vLeaf; varying vec4 vInfo; varying float vFade;
      #include <common>
      ${AIR_GLSL}
      ${LEAF_GLSL}
      ${COMMON}
      ${LAMP_FRAGMENT}
      void main() {
        float a = 1.0;
        #ifdef HALUS
          a = partOf(vFade);
          if (a < 0.03) discard;
        #else
          if (vFade < 1.0 && grain(gl_FragCoord.xy) >= vFade) discard;
        #endif
        vec3 n = normalize(vN);
        vec3 light = uSunLight * vInfo.z * 0.7 * max(dot(n, uSunDir), 0.0) + mix(uGroundLight, uSkyLight, n.y * 0.5 + 0.5) * vInfo.w * 0.6 + lampLight(n, 0.8);
        gl_FragColor = vec4(throughAir(texture2D(tBark, vTex).rgb * light, vRay), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  m.alphaToCoverage = true
  return m
}

/** One card per plant showing the scan from where the camera stands */
/** Share of its card that the crown of a plant fills */
const CROWN = 0.8

function cardMaterial(species: Species): THREE.ShaderMaterial {
  const scan = SCANS[species]
  const m = new THREE.ShaderMaterial({
    name: `kartu_${species}`,
    uniforms: {
      ...lightUniforms(),
      uNear: near[species],
      uHalf: { value: scan.half },
      uWall: wallAt,
      uCentre: { value: new THREE.Vector3(...scan.centre) },
      tColour: { value: photoTexture(`/textures/pohon/${pictureOf(species)}_warna.webp`, true, false, 2) },
      tShape: { value: photoTexture(`/textures/pohon/${pictureOf(species)}_arah.webp`, false, false, 2) },
      uTone: { value: new THREE.Vector3(...scan.tone) },
    },
    vertexShader: /* glsl */ `
      ${LAMP_VERTEX}
      attribute vec4 aPlace, aInfo; attribute float aTurn;
      uniform float uHalf, uNear, uWind, uWall; uniform vec3 uCentre;
      varying vec2 vA, vB, vC; varying vec3 vRay;
      flat varying vec2 vCa, vCb, vCc; flat varying vec3 vW, vRight, vUp, vTo; flat varying vec4 vInfo; flat varying float vFade;
      const float V = ${VIEWS.toFixed(1)};
      vec2 onFrame(vec2 ij, vec3 p) {
        vec2 q = ij / (V - 1.0) * 2.0 - 1.0;
        float x = (q.x + q.y) * 0.5, y = (q.x - q.y) * 0.5;
        vec3 d = normalize(vec3(x, y, 1.0 - abs(x) - abs(y)));
        vec3 r = normalize(cross(vec3(0.0, 0.0, 1.0), d));
        return vec2(dot(p, r), dot(p, cross(d, r))) * 0.5 + 0.5;
      }
      void main() {
        float s = aPlace.w, c = cos(aTurn), n = sin(aTurn);
        vec3 mid = aPlace.xyz + vec3(c * uCentre.x + n * uCentre.z, uCentre.y, -n * uCentre.x + c * uCentre.z) * s;
        vec3 to = cameraPosition - mid; float dist = length(to); to /= dist;
        vec3 right = cross(vec3(0.0, 1.0, 0.0), to); right = length(right) < 1e-3 ? vec3(1.0, 0.0, 0.0) : normalize(right);
        vec3 up = cross(to, right);
        vec3 off = (right * position.x + up * position.y) * uHalf * s;
        // The card stands at the front of the crown, so slopes behind it do not cut it in half
        float ahead = min(uHalf * s * 0.55, dist * 0.3);
        vec3 w = mid + to * ahead + off * (dist - ahead) / dist;
        w.x += sin(uWind * 1.1 + aPlace.x * 0.31 + aPlace.z * 0.23) * 0.010 * s * (position.y + 1.0) * uHalf;

        // Into the plant's own frame, in the axes the pictures were taken in (Z up)
        vec3 v = vec3(c * to.x - n * to.z, to.y, n * to.x + c * to.z);
        vec3 b = normalize(vec3(v.x, -v.z, max(v.y, 0.03)));
        b /= abs(b.x) + abs(b.y) + b.z;
        vec2 g = (vec2(b.x + b.y, b.x - b.y) * 0.5 + 0.5) * (V - 1.0);
        vec2 cell = min(floor(g), V - 2.0), f = g - cell;
        bool low = f.x + f.y < 1.0;
        vCa = cell + (low ? vec2(0.0) : vec2(1.0)); vCb = cell + vec2(1.0, 0.0); vCc = cell + vec2(0.0, 1.0);
        vW = low ? vec3(1.0 - f.x - f.y, f.x, f.y) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x);
        vec3 o = off / (uHalf * s);
        vec3 p = vec3(c * o.x - n * o.z, -(n * o.x + c * o.z), o.y);
        vA = onFrame(vCa, p); vB = onFrame(vCb, p); vC = onFrame(vCc, p);

        vRight = right; vUp = up; vTo = to; vInfo = aInfo;
        vFade = 1.0 - smoothstep(uNear * 0.78, uNear * 0.89, distance(aPlace.xyz + vec3(0.0, uCentre.y * s, 0.0), cameraPosition));
        vRay = w - cameraPosition;
        #ifdef LAMPS
          vLamp = lampsAt(aPlace.xz, position.y * 0.5 + 0.5);
        #endif
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        if (vFade > 0.999 || mid.z + uHalf * s * ${CROWN} > uWall) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tColour, tShape; uniform vec3 uTone;
      varying vec2 vA, vB, vC; varying vec3 vRay;
      flat varying vec2 vCa, vCb, vCc; flat varying vec3 vW, vRight, vUp, vTo; flat varying vec4 vInfo; flat varying float vFade;
      #include <common>
      ${AIR_GLSL}
      ${LEAF_GLSL}
      ${COMMON}
      ${bloomGlsl(species)}
      ${LAMP_FRAGMENT}
      /** Keeps the neighbouring pictures out, however blurred the sheet gets */
      float inside(vec2 q, vec2 px) { vec2 e = min(q, 1.0 - q) - 0.004; return smoothstep(0.0, 1.0, min(e.x, e.y) / (1.6 * max(px.x, px.y) + 0.004)); }
      vec2 onSheet(vec2 cell, vec2 q) { q = (cell + clamp(q, 0.004, 0.996)) / ${VIEWS.toFixed(1)}; return vec2(q.x, 1.0 - q.y); }
      void main() {
        #ifndef HALUS
          if (vFade > 0.0 && grain(gl_FragCoord.xy) < vFade) discard;
        #endif
        vec2 qa = onSheet(vCa, vA), qb = onSheet(vCb, vB), qc = onSheet(vCc, vC);
        vec4 a = texture2D(tColour, qa), b = texture2D(tColour, qb), c = texture2D(tColour, qc);
        vec2 px = fwidth(vA);
        vec3 k = vW * vec3(a.a * inside(vA, px), b.a * inside(vB, px), c.a * inside(vC, px));
        float sum = k.x + k.y + k.z;
        float cov = cover(sum, vA * float(textureSize(tColour, 0).x) / ${VIEWS.toFixed(1)}, 0.36);
        #ifdef HALUS
          cov *= partOf(1.0 - vFade);
        #endif
        if (cov < 0.03) discard;
        k /= max(sum, 1e-3);
        vec3 col = a.rgb * k.x + b.rgb * k.y + c.rgb * k.z;
        vec3 sh = texture2D(tShape, qa).rgb * k.x + texture2D(tShape, qb).rgb * k.y + texture2D(tShape, qc).rgb * k.z;
        vec2 nxy = sh.xy * 2.0 - 1.0;
        vec3 n = normalize(vRight * nxy.x + vUp * nxy.y + vTo * sqrt(max(0.06, 1.0 - dot(nxy, nxy))));
        float open = smoothstep(0.05, 0.95, sh.b);
        // Only leaves take the plant's tint; bark keeps its own colour
        float leaf = smoothstep(0.86, 1.02, col.g / max(col.r, 1e-3));
        col *= mix(vec3(1.0), uTone * tintOf(vInfo.xy), leaf) * (0.62 + 0.42 * open);
        ${scan.bloom ? 'col = mix(col, flowers(col, vA * 1.2 + vInfo.x, 0.6, open), leaf);' : ''}
        vec3 lamps = lampLight(n, open);
        col = col * (leafLight(n, vTo, open, vInfo.zw) + lamps) + lamps * 0.045 * open * leaf;
        gl_FragColor = vec4(throughAir(col, vRay), cov);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  m.alphaToCoverage = true
  return m
}

interface NearParts {
  leaves: THREE.BufferGeometry
  wood: THREE.BufferGeometry[]
}

let library: Promise<Record<Species, NearParts>> | null = null

function loadScans(): Promise<Record<Species, NearParts>> {
  library ??= gltfLoader.loadAsync('/models/pohon-scan.glb').then((gltf) => {
    const parts = Object.fromEntries(SPECIES.map((s) => [s, { leaves: null as unknown as THREE.BufferGeometry, wood: [] }])) as unknown as Record<Species, NearParts>
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const m = /^(\w+)_(daun|kayu(\d))/.exec(o.name) ?? /^(\w+)_(daun|kayu(\d))/.exec(o.parent?.name ?? '')
      if (!m) return
      const geometry = (o.geometry as THREE.BufferGeometry).applyMatrix4(o.matrixWorld)
      const p = parts[m[1] as Species]
      if (m[2] === 'daun') p.leaves = geometry
      else p.wood[Number(m[3])] = geometry
    })
    for (const s of SPECIES) if (SCANS[s].as) parts[s] = parts[SCANS[s].as!]
    return parts
  })
  return library
}

interface Stand {
  species: Species
  /** Rows of PLANT numbers */
  rows: Float32Array
  info: Float32Array
  leaves: THREE.InstancedMesh
  wood: THREE.InstancedMesh[]
  nearInfo: THREE.InstancedBufferAttribute
  /** r, g, b from the town and r, g, b from the park for every plant, with the copies used up close */
  lamps?: { all: Float32Array; town: THREE.InstancedBufferAttribute; park: THREE.InstancedBufferAttribute }
}

const CARD = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])

/** All scanned trees of one place */
export class ScanForest {
  readonly group = new THREE.Group()
  private readonly stands: Stand[] = []
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly at = new THREE.Vector3()
  private readonly size = new THREE.Vector3()
  private readonly side = new THREE.Vector3()
  private readonly ahead = new THREE.Vector3()

  private constructor(private readonly reach: number) {
    this.group.name = 'hutan'
  }

  static async plant(
    layout: Partial<Record<Species, readonly number[]>>,
    mobile: boolean,
    lamps?: Partial<Record<Species, readonly number[]>>,
  ): Promise<ScanForest> {
    const parts = await loadScans()
    const forest = new ScanForest(mobile ? 0.55 : 1)
    for (const species of SPECIES) {
      const list = layout[species]
      if (list?.length) forest.add(species, Float32Array.from(list), parts[species], mobile, lamps?.[species])
    }
    return forest
  }

  private add(species: Species, rows: Float32Array, parts: NearParts, mobile: boolean, lampList?: readonly number[]) {
    const n = rows.length / PLANT
    const place = new Float32Array(n * 4)
    const turn = new Float32Array(n)
    const info = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      const r = i * PLANT
      place.set([rows[r], rows[r + 1], rows[r + 2], rows[r + 4]], i * 4)
      turn[i] = rows[r + 3]
      info.set([(i * 0.61803398) % 1, (i * 0.41421356 + rows[r] * 0.013) % 1, rows[r + 5], rows[r + 6]], i * 4)
      if (info[i * 4 + 1] < 0) info[i * 4 + 1] += 1
    }
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(CARD, 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4))
    g.setAttribute('aTurn', new THREE.InstancedBufferAttribute(turn, 1))
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 4))
    g.instanceCount = n
    const lampAll = lampList && Float32Array.from(lampList, (v) => Math.min(v, 1.6))
    const lampPair = (count: number) => [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3))
    const dressed = <M extends THREE.ShaderMaterial>(m: M): M => {
      if (lampAll) m.defines = { ...m.defines, LAMPS: '' }
      // Phones draw without antialiasing, so there is no part of a pixel to cover
      if (!mobile) m.defines = { ...m.defines, HALUS: '' }
      return m
    }
    if (lampAll) {
      const [town, own] = lampPair(n)
      for (let i = 0; i < n; i++) {
        town.set(lampAll.subarray(i * 6, i * 6 + 3), i * 3)
        own.set(lampAll.subarray(i * 6 + 3, i * 6 + 6), i * 3)
      }
      g.setAttribute('aTown', town)
      g.setAttribute('aPark', own)
    }
    const cards = new THREE.Mesh(g, dressed(cardMaterial(species)))
    cards.frustumCulled = false
    cards.name = `${species}:kartu`
    this.group.add(cards)

    const most = Math.min(n, Math.round(SCANS[species].most * (mobile ? 0.5 : 1)))
    const nearInfo = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
    nearInfo.setUsage(THREE.DynamicDrawUsage)
    const [nearTown, nearPark] = lampAll ? lampPair(most) : []
    nearTown?.setUsage(THREE.DynamicDrawUsage)
    nearPark?.setUsage(THREE.DynamicDrawUsage)
    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, name: string) => {
      const own = new THREE.BufferGeometry()
      own.index = geometry.index
      for (const [k, a] of Object.entries(geometry.attributes)) own.setAttribute(k, a)
      own.setAttribute('aInfo', nearInfo)
      if (lampAll) {
        own.setAttribute('aTown', nearTown)
        own.setAttribute('aPark', nearPark)
      }
      const mesh = new THREE.InstancedMesh(own, material, most)
      mesh.count = 0
      mesh.frustumCulled = false
      mesh.name = `${species}:${name}`
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.group.add(mesh)
      return mesh
    }
    const leaves = instanced(parts.leaves, dressed(sprayMaterial(species)), 'daun')
    const wood = parts.wood.map((w, i) => {
      const mesh = instanced(w, dressed(woodMaterial(species, SCANS[species].wood[i] ?? 'ranting')), 'kayu')
      mesh.instanceMatrix = leaves.instanceMatrix
      return mesh
    })
    this.stands.push({ species, rows, info, leaves, wood, nearInfo, lamps: lampAll && { all: lampAll, town: nearTown, park: nearPark } })
  }

  /**
   * Swaps the cards around the camera for real trees; call right before the place is drawn.
   * @param wall only what lies north of this line across z is drawn
   */
  update(camera: THREE.PerspectiveCamera, time: number, wall = 1e9) {
    wind.value = time
    wallAt.value = wall
    const eye = camera.position
    camera.getWorldDirection(this.ahead)
    this.side.set(-this.ahead.z, 0, this.ahead.x).normalize()
    const flat = Math.hypot(this.ahead.x, this.ahead.z)
    const spread = Math.tan((camera.fov * Math.PI) / 360) * Math.max(camera.aspect, 1) * 1.35 + 0.15
    for (const s of this.stands) {
      const scan = SCANS[s.species]
      const limit = scan.near * this.reach
      const found: [number, number][] = []
      for (let i = 0, r = 0; r < s.rows.length; i++, r += PLANT) {
        const dx = s.rows[r] - eye.x
        const dz = s.rows[r + 2] - eye.z
        if (dx > limit || dx < -limit || dz > limit || dz < -limit) continue
        const size = s.rows[r + 4]
        if (s.rows[r + 2] + scan.half * size * CROWN > wall) continue
        const d = Math.hypot(dx, s.rows[r + 1] + scan.centre[1] * size - eye.y, dz)
        if (d > limit) continue
        // Beside or behind the picture; above and below stay, the pool mirrors them
        const along = (dx * this.ahead.x + dz * this.ahead.z) / Math.max(flat, 0.2)
        if (flat > 0.5 && Math.abs(dx * this.side.x + dz * this.side.z) > Math.max(along, 0) * spread + 2.2 * scan.half * size) continue
        found.push([d, i])
      }
      const most = s.leaves.instanceMatrix.count
      let edge = limit
      if (found.length > most) {
        found.sort((a, b) => a[0] - b[0])
        edge = found[most][0]
        found.length = most
      }
      near[s.species].value = edge
      found.forEach(([, i], k) => {
        const r = i * PLANT
        this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, s.rows[r + 3])
        this.m.compose(this.at.set(s.rows[r], s.rows[r + 1], s.rows[r + 2]), this.q, this.size.setScalar(s.rows[r + 4]))
        s.leaves.setMatrixAt(k, this.m)
        s.nearInfo.set(s.info.subarray(i * 4, i * 4 + 4), k * 4)
        if (s.lamps) {
          s.lamps.town.set(s.lamps.all.subarray(i * 6, i * 6 + 3), k * 3)
          s.lamps.park.set(s.lamps.all.subarray(i * 6 + 3, i * 6 + 6), k * 3)
        }
      })
      s.leaves.count = found.length
      for (const w of s.wood) w.count = found.length
      if (found.length) {
        s.leaves.instanceMatrix.needsUpdate = true
        s.nearInfo.needsUpdate = true
        if (s.lamps) s.lamps.town.needsUpdate = s.lamps.park.needsUpdate = true
      }
    }
  }
}
