import * as THREE from 'three'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { planGlsl, type GroundPlan } from './GroundPlan'
import { PARK_GLSL, park } from './Park'
import { PANE_ATTRIBUTES, PANE_VARYINGS, ROOM_NEAR_GLSL } from './Windows'

/** Lightmap texels store `radiance / BAKE_RANGE` in sRGB; must match K_LM used for the Blender bake. */
export const BAKE_RANGE = 2.4

/** Same sun the Blender bake used, converted to Three.js axes (Y up). */
export const SUN_DIR = new THREE.Vector3(0.52, 0.59, 0.62).normalize()

export const gltfLoader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

const textureLoader = new THREE.TextureLoader()
const cache = new Map<string, THREE.Texture>()

export function photoTexture(url: string, srgb: boolean, tile = true, aniso = 8, repeat = 1): THREE.Texture {
  const key = `${url}|${srgb}|${tile}|${repeat}`
  const hit = cache.get(key)
  if (hit) return hit
  const t = textureLoader.load(url)
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.wrapS = t.wrapT = tile ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  t.flipY = false
  t.anisotropy = aniso
  if (repeat !== 1) t.repeat.set(repeat, repeat)
  cache.set(key, t)
  return t
}

export interface SurfaceSpec {
  /** Texture basename in /textures/pbr (or absolute path without suffix) */
  tex?: string
  /** How often the photo repeats where the model's own coordinates count one */
  repeat?: number
  color?: [number, number, number]
  roughness?: number
  metalness?: number
  normal?: number
  /** Breaks up visible tiling on large ground surfaces */
  macro?: boolean
  /** Share of the photo's colour taken out, 0..1 */
  grey?: number
}

const SURFACES: Record<string, SurfaceSpec> = {
  paving: { tex: 'concrete_pavement', color: [0.98, 0.98, 1], roughness: 0.9, macro: true },
  asphalt: { tex: 'asphalt_04', color: [0.4, 0.41, 0.44], roughness: 0.86, macro: true },
  grass: { tex: 'leafy_grass', color: [0.72, 0.92, 0.5], roughness: 1, macro: true },
  soil: { tex: 'forrest_ground_01', color: [1, 0.96, 0.9], roughness: 1, macro: true },
  plaster: { tex: 'white_plaster_02', color: [0.9, 0.9, 0.89], roughness: 0.82 },
  stone: { tex: 'stone_tile_wall', color: [0.42, 0.41, 0.42], roughness: 0.8, normal: 1.4 },
  rooftile: { tex: 'clay_roof_tiles_02', color: [0.8, 0.36, 0.33], roughness: 0.75 },
  metalroof: { tex: 'box_profile_metal_sheet', color: [0.78, 0.075, 0.14], roughness: 0.42, normal: 1.3 },
  pavers: { tex: 'pavement_02', roughness: 0.88 },
  concrete: { tex: 'concrete_wall_008', roughness: 0.9 },
  lattice: { tex: '/textures/boyolali/kisi', roughness: 0.8 },
  scale: { tex: '/textures/boyolali/sisik_putih', roughness: 0.78, normal: 1.4 },
  kerb_putih: { color: [0.72, 0.72, 0.69], roughness: 0.8 },
  kerb_hitam: { color: [0.03, 0.03, 0.032], roughness: 0.75 },
  besi: { color: [0.02, 0.02, 0.023], roughness: 0.5, metalness: 0.4 },
  tembaga: { color: [0.5, 0.19, 0.09], roughness: 0.42, metalness: 0.45 },
  kuningan: { color: [0.55, 0.41, 0.17], roughness: 0.4, metalness: 0.45 },
  kaca: { color: [0.018, 0.026, 0.032], roughness: 0.07 },
  huruf: { color: [0.4, 0.41, 0.42], roughness: 0.4 },
  toska: { color: [0.11, 0.47, 0.48], roughness: 0.6 },
  putih: { color: [0.78, 0.78, 0.76], roughness: 0.6 },
  marka: { color: [0.62, 0.62, 0.58], roughness: 0.8 },
  marka_kuning: { color: [0.6, 0.4, 0.05], roughness: 0.8 },
  merah: { color: [0.52, 0.025, 0.03], roughness: 0.45 },
  tangki: { color: [0.6, 0.03, 0.025], roughness: 0.4 },
  cat_putih: { color: [0.74, 0.74, 0.74], roughness: 0.35 },
  cat_perak: { color: [0.38, 0.39, 0.41], roughness: 0.35, metalness: 0.3 },
  cat_merah: { color: [0.38, 0.02, 0.025], roughness: 0.35 },
  kayu: { color: [0.24, 0.13, 0.065], roughness: 0.75 },
  batu_gelap: { color: [0.12, 0.115, 0.11], roughness: 0.9 },
  biru_rambu: { color: [0.02, 0.1, 0.5], roughness: 0.4 },
  lampu: { color: [0.8, 0.78, 0.7], roughness: 0.3 },
  jgputih: { tex: '/textures/jamgadang/jgputih', color: [0.94, 0.94, 0.93], roughness: 0.72, normal: 0.6 },
  jgbatu: { tex: '/textures/jamgadang/jgbatu', roughness: 0.85, normal: 1.3 },
  jgatap: { tex: '/textures/jamgadang/jgatap', color: [0.8, 0.82, 0.82], roughness: 0.5, normal: 1.2 },
  jgukir: { tex: '/textures/jamgadang/jgukir', roughness: 0.6 },
  sabak: { tex: '/textures/jamgadang/sabak', roughness: 0.55 },
  plaza: { tex: '/textures/jamgadang/plaza', roughness: 0.88, macro: true },
  lis_abu: { color: [0.115, 0.13, 0.14], roughness: 0.6 },
  jendela: { color: [0.095, 0.108, 0.118], roughness: 0.45 },
  gelap: { color: [0.006, 0.006, 0.007], roughness: 0.9 },
  lisplang: { color: [0.27, 0.095, 0.035], roughness: 0.5 },
  jam_muka: { color: [0.95, 0.95, 0.93], roughness: 0.4 },
  jam_ring: { color: [0.02, 0.022, 0.025], roughness: 0.35 },
  dinding_krem: { color: [0.62, 0.54, 0.4], roughness: 0.85 },
  dinding_abu: { color: [0.5, 0.5, 0.48], roughness: 0.85 },
  dinding_hijau: { color: [0.36, 0.47, 0.42], roughness: 0.85 },
  dinding_bata: { color: [0.42, 0.22, 0.15], roughness: 0.85 },
  atap_merah: { color: [0.36, 0.09, 0.06], roughness: 0.7 },
  atap_biru: { color: [0.13, 0.3, 0.36], roughness: 0.6 },
  atap_gelap: { color: [0.075, 0.07, 0.065], roughness: 0.7 },
  atap_seng: { color: [0.36, 0.37, 0.37], roughness: 0.5 },
  baja: { color: [0.5, 0.51, 0.52], roughness: 0.28, metalness: 0.6 },
  papan: { color: [0.75, 0.75, 0.73], roughness: 0.5 },
  teks: { color: [0.02, 0.02, 0.022], roughness: 0.5 },
  teks_merah: { color: [0.4, 0.03, 0.03], roughness: 0.5 },
  kaca_ruko: { color: [0.03, 0.04, 0.05], roughness: 0.1 },
  batu_hitam: { tex: 'rock_face_03', color: [0.5, 0.51, 0.54], grey: 0.8, roughness: 0.66, normal: 1.7 },
  dinding_batu: { tex: 'rock_wall_08', color: [0.78, 0.76, 0.72], roughness: 0.88, normal: 1.3 },
  slab: { tex: '/textures/simpang/slab', roughness: 0.85, macro: true },
  tegel: { tex: '/textures/simpang/tegel', roughness: 0.6, macro: true },
  catur: { tex: '/textures/simpang/catur', roughness: 0.7, macro: true },
  batu_alam: { tex: 'rock_wall_08', color: [1, 0.9, 0.76], roughness: 0.88, normal: 1.4 },
  jalur: { color: [0.62, 0.57, 0.48], roughness: 0.85 },
  dinding_kuning: { color: [0.66, 0.5, 0.24], roughness: 0.85 },
  kisi_kuning: { color: [0.55, 0.62, 0.16], roughness: 0.6 },
  lampu_taman: { color: [0.4, 0.3, 0.18], roughness: 0.4 },
  lampu_led: { color: [0.4, 0.31, 0.13], roughness: 0.4 },
  lampu_jalan: { color: [0.36, 0.38, 0.4], roughness: 0.4 },
  lampu_sorot: { color: [0.4, 0.38, 0.33], roughness: 0.4 },
  neon_merah: { color: [0.2, 0.02, 0.015], roughness: 0.4 },
  neon_biru: { color: [0.015, 0.04, 0.2], roughness: 0.4 },
  neon_hijau: { color: [0.015, 0.15, 0.05], roughness: 0.4 },
  neon_putih: { color: [0.2, 0.2, 0.2], roughness: 0.4 },
  neon_kuning: { color: [0.2, 0.14, 0.02], roughness: 0.4 },
  neon_ungu: { color: [0.15, 0.02, 0.15], roughness: 0.4 },
  kerikil: { color: [0.17, 0.16, 0.15], roughness: 0.95 },
  perunggu: { color: [0.125, 0.07, 0.045], roughness: 0.42, metalness: 0.3 },
  huruf_putih: { color: [0.84, 0.84, 0.83], roughness: 0.4 },
  huruf_sisi: { color: [0.2, 0.205, 0.215], roughness: 0.35 },
  bolar: { color: [0.16, 0.05, 0.035], roughness: 0.5 },
  tiang: { color: [0.11, 0.06, 0.042], roughness: 0.5 },
  air_kolam: { color: [0.035, 0.018, 0.012], roughness: 0.06 },
  baliho: { color: [0.02, 0.13, 0.42], roughness: 0.4 },
  lampu_kaca: { color: [0.8, 0.78, 0.7], roughness: 0.3 },
  pipa: { color: [0.42, 0.43, 0.44], roughness: 0.4, metalness: 0.5 },
  papan_kayu: { color: [0.36, 0.23, 0.12], roughness: 0.85 },
  bata_merah: { color: [0.42, 0.13, 0.07], roughness: 0.9 },
  semen: { color: [0.46, 0.44, 0.4], roughness: 0.95 },
  tulangan: { color: [0.2, 0.085, 0.045], roughness: 0.7, metalness: 0.3 },
  bekisting: { color: [0.3, 0.19, 0.09], roughness: 0.8 },
  jaring: { color: [0.05, 0.26, 0.12], roughness: 0.9 },
  pasir: { tex: 'forrest_ground_01', color: [1.35, 1.12, 0.78], roughness: 1 },
  oranye_alat: { color: [0.62, 0.17, 0.02], roughness: 0.5 },
  gelap_logam: { color: [0.05, 0.05, 0.052], roughness: 0.6 },
  hijau_alat: { color: [0.05, 0.2, 0.12], roughness: 0.5 },
  kanopi: { tex: 'kanopi', roughness: 0.95, normal: 0.9 },
  aspal: { tex: 'asphalt_04', color: [0.52, 0.53, 0.56], roughness: 0.88 },
  aspal_tua: { tex: 'asphalt_04', color: [0.72, 0.71, 0.69], roughness: 0.95 },
  pagar_merah: { color: [0.46, 0.03, 0.022], roughness: 0.55 },
  baja_merah: { color: [0.5, 0.032, 0.022], roughness: 0.42 },
  beton_dek: { tex: 'concrete_wall_008', color: [0.95, 0.92, 0.86], roughness: 0.85 },
  beton_tiang: { tex: 'concrete_wall_008', color: [0.86, 0.83, 0.77], roughness: 0.9 },
  lampu_j: { color: [0.35, 0.36, 0.37], roughness: 0.4 },
  daun_pisang: { color: [0.15, 0.36, 0.045], roughness: 0.5 },
  batang_pisang: { color: [0.24, 0.29, 0.1], roughness: 0.8 },
  daun_rambat: { color: [0.075, 0.2, 0.028], roughness: 0.65 },
  akar: { color: [0.09, 0.065, 0.04], roughness: 0.9 },
  kayu_mati: { tex: 'dead_tree_trunk', color: [0.8, 0.8, 0.78], roughness: 0.9 },
  Sapi_Kuku: { color: [0.13, 0.135, 0.15], roughness: 0.55 },
  Sapi_Tanduk: { color: [0.045, 0.04, 0.045], roughness: 0.45 },
  Sapi_Jambul: { color: [0.62, 0.56, 0.57], roughness: 0.85 },
  Sapi_Tali: { color: [0.085, 0.03, 0.04], roughness: 0.8 },
  Sapi_Lonceng: { color: [0.5, 0.2, 0.11], roughness: 0.4, metalness: 0.35 },
  Sapi_Mata: { color: [0.82, 0.82, 0.8], roughness: 0.18 },
  Sapi_Pupil: { color: [0.008, 0.008, 0.01], roughness: 0.08 },
}

const texPath = (name: string, kind: 'diff' | 'nor') =>
  `${name.startsWith('/') ? name : `/textures/pbr/${name}`}_${kind}.webp`

/**
 * PBR material fed by photographed CC0 surfaces (Poly Haven) under the names used in Blender. `own` is what a place
 * wears instead of the shared surface of that name.
 */
export function surfaceMaterial(name: string, own?: SurfaceSpec): THREE.MeshStandardMaterial {
  const spec = own ?? SURFACES[name.replace(/^BYL_/, '')] ?? { color: [0.5, 0.5, 0.5] }
  const m = new THREE.MeshStandardMaterial({
    name,
    roughness: spec.roughness ?? 0.8,
    metalness: spec.metalness ?? 0,
  })
  if (spec.color) m.color.setRGB(...spec.color)
  if (spec.tex) {
    m.map = photoTexture(texPath(spec.tex, 'diff'), true, true, 8, spec.repeat)
    m.normalMap = photoTexture(texPath(spec.tex, 'nor'), false, true, 8, spec.repeat)
    m.normalScale.setScalar(spec.normal ?? 1)
  }
  if (spec.macro) m.userData.macro = true
  if (spec.grey) m.userData.grey = spec.grey
  return m
}

/** 0 with all lamps off, 1 with street lamps and windows lit. Set by each world before it draws. */
export const nightfall = { value: 0 }

/**
 * `range` is the brightness stored as 1, for light baked at night on its own scale. `late` is a second layer of light,
 * from the lamps of the park, that comes on where the park has been switched on.
 */
export type BakeSource =
  | { kind: 'map'; texture: THREE.Texture; channel: 0 | 1; range?: number; late?: { texture: THREE.Texture; range: number }; plan?: GroundPlan }
  | { kind: 'vertex'; range?: number; late?: number }
  | { kind: 'constant'; value: number }

/** World position of the pixel being shaded, from what every standard material already knows */
const HERE = 'cameraPosition + (-vViewPosition) * mat3(viewMatrix)'

/**
 * Replaces realtime diffuse light with the light baked in Blender Cycles (sun, sky, bounce, tree shadows).
 * The realtime sun only contributes highlights and the relief of the normal map.
 */
export function applyBakedLight(m: THREE.MeshStandardMaterial, src: BakeSource): THREE.MeshStandardMaterial {
  if (src.kind === 'map') {
    const lm = src.texture
    lm.channel = src.channel
    m.lightMap = lm
  }
  // At night the light in the vertices is read on its own instead of tinting the surface
  const night = src.kind !== 'constant' && src.range !== undefined
  const range = (src.kind !== 'constant' && src.range) || BAKE_RANGE
  const lateMap = src.kind === 'map' ? src.late : undefined
  const lateVertex = src.kind === 'vertex' ? src.late : undefined
  const late = lateMap?.range ?? lateVertex
  if (lateMap) lateMap.texture.channel = lateMap.texture.channel || (src.kind === 'map' ? src.channel : 0)
  if (src.kind === 'vertex') m.vertexColors = !night
  const plan = src.kind === 'map' ? src.plan : undefined
  const early =
    src.kind === 'map'
      ? `${plan ? `planLight(lightMap, (${HERE}).xz)` : 'texture2D(lightMap, vLightMapUv).rgb'} * ${range.toFixed(2)}`
      : src.kind === 'vertex'
        ? `${night ? 'vEarly' : 'vec3(1.0)'} * ${range.toFixed(2)}`
        : `vec3(${src.value.toFixed(3)})`
  const baked = late
    ? `${early} + ${lateMap ? 'texture2D(tLate, vLightMapUv).rgb' : 'vLate'} * (${late.toFixed(2)} * parkOn((${HERE}).xz))`
    : early
  const macro = m.userData.macro
    ? `#include <map_fragment>
       { float mv = texture2D(map, vMapUv * 0.131).g * 0.6 + texture2D(map, vMapUv * 0.037 + 0.37).g * 0.6;
         float mavg = texture2D(map, vec2(0.5), 12.0).g * 1.2 + 1e-3;
         diffuseColor.rgb *= clamp(0.42 + 0.58 * mv / mavg, 0.55, 1.5); }`
    : '#include <map_fragment>'
  const grey = m.userData.grey as number | undefined
  const toned = grey
    ? `${macro}
       diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * vec3(1.05, 1.0, 0.93), ${grey.toFixed(2)});`
    : macro

  m.onBeforeCompile = (shader) => {
    if (plan) shader.fragmentShader = `${planGlsl(plan)}\n${shader.fragmentShader}`
    if (plan?.plot) shader.uniforms.uStands = plan.plot.stands
    if (late) {
      shader.uniforms.uPark = park
      if (lateMap) shader.uniforms.tLate = { value: lateMap.texture }
      shader.fragmentShader = `${lateMap ? 'uniform sampler2D tLate;' : ''}\n${PARK_GLSL}\n${shader.fragmentShader}`
    }
    if (night && src.kind === 'vertex') {
      const names = `varying vec3 vEarly;${late ? ' varying vec3 vLate;' : ''}`
      shader.fragmentShader = `${names}\n${shader.fragmentShader}`
      shader.vertexShader = `attribute vec3 color;${late ? ' attribute vec3 color_1;' : ''} ${names}\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvEarly = color;${late ? ' vLate = color_1;' : ''}`,
      )
    }
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', toned).replace(
      '#include <lights_fragment_end>',
      `#include <lights_fragment_end>
      {
        vec3 bakedLight = ${baked};
        float relief = 1.0;
        #if NUM_DIR_LIGHTS > 0
          vec3 sunV = directionalLights[0].direction;
          relief = (max(dot(normal, sunV), 0.0) + 0.45) / (max(dot(nonPerturbedNormal, sunV), 0.0) + 0.45);
          relief = clamp(relief, 0.45, 1.6);
        #endif
        float lit = smoothstep(${night ? '0.0, 0.7' : '0.35, 1.15'}, max(bakedLight.r, max(bakedLight.g, bakedLight.b)));
        // In the shade the light comes from all sides and flattens the relief
        relief = mix(1.0, relief, 0.45 + 0.55 * lit);
        reflectedLight.directDiffuse = vec3(0.0);
        reflectedLight.indirectDiffuse = bakedLight * relief * material.diffuseColor;
        reflectedLight.directSpecular *= lit;
        reflectedLight.indirectSpecular *= mix(0.45, 1.0, lit);
      }`,
    )
  }
  const macroKey = `${m.userData.macro ? 'macro' : ''}${grey ?? ''}`
  m.customProgramCacheKey = () => `baked:${src.kind}${plan ? ':denah' : ''}:${src.kind === 'constant' ? src.value : `${range}:${late ?? ''}:${night}`}:${macroKey}`
  return m
}

type Glow = { light: readonly [number, number, number]; park?: boolean }

/** Light given off by lamps and signs; those of the park wait until it is switched on */
const GLOWS: Record<string, Glow> = {
  lampu: { light: [3, 1.75, 0.8] },
  lampu_kaca: { light: [3, 1.75, 0.8] },
  lampu_taman: { light: [5.2, 3.0, 1.2], park: true },
  lampu_led: { light: [9, 6.2, 2.0], park: true },
  lampu_sorot: { light: [7, 6, 4.2], park: true },
  huruf_putih: { light: [2.2, 2.4, 2.7], park: true },
  lampu_jalan: { light: [5.4, 6.0, 6.8] },
  neon_merah: { light: [3.4, 0.16, 0.1] },
  neon_biru: { light: [0.18, 0.5, 3.6] },
  neon_hijau: { light: [0.14, 2.6, 0.7] },
  neon_putih: { light: [2.8, 3.0, 3.3] },
  neon_kuning: { light: [3.2, 2.0, 0.3] },
  neon_ungu: { light: [2.6, 0.24, 3.2] },
}

/** What a material of this name gives off after dark: a lamp, lit windows, or nothing */
export function glowOf(name: string): Glow | 'jendela' | null {
  const n = name.replace(/^BYL_/, '')
  return /^(kaca|kaca_ruko|jendela)$/.test(n) ? 'jendela' : (GLOWS[n] ?? null)
}

/** Lamps and some of the windows light up when night falls */
export function glowAtNight(m: THREE.MeshStandardMaterial, glow: Glow | 'jendela'): THREE.MeshStandardMaterial {
  const base = m.onBeforeCompile
  const baseKey = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    base.call(m, shader, renderer)
    shader.uniforms.uNight = nightfall
    const byPark = glow !== 'jendela' && glow.park
    if (byPark) {
      shader.uniforms.uPark = park
      if (!shader.fragmentShader.includes('float parkOn')) shader.fragmentShader = `${PARK_GLSL}\n${shader.fragmentShader}`
    }
    if (glow === 'jendela') {
      shader.vertexShader = `${PANE_ATTRIBUTES} ${PANE_VARYINGS}\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = aPane; vSeed = aSeed;')
      shader.fragmentShader = `${PANE_VARYINGS}\n${shader.fragmentShader}`.replace('void main() {', `${ROOM_NEAR_GLSL.head}\nvoid main() {`)
    }
    shader.fragmentShader = `uniform float uNight;\n${shader.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      glow === 'jendela'
        ? `#include <emissivemap_fragment>
        if (uNight > 0.0) {
          vec3 p = ${HERE}; ${ROOM_NEAR_GLSL.main}
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.40, 0.36), bar);
          totalEmissiveRadiance += room * (1.0 - bar) * uNight;
        }`
        : `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(${glow.light.map((v) => v.toFixed(2)).join(', ')}) * (uNight${byPark ? ` * parkOn((${HERE}).xz)` : ''});`,
    )
  }
  m.customProgramCacheKey = () => `${baseKey}|malam:${glow === 'jendela' ? glow : `${glow.light}:${glow.park ?? ''}`}`
  return m
}

/** Horizon colour shared by every hazed surface; the sky updates it each frame. */
export const aerialHaze = { value: new THREE.Color('#c4d8e6') }

export interface PhotoGroundSpec {
  /** Poly Haven surface for walkable slopes */
  flat: string
  /** Poly Haven surface for cliffs */
  steep: string
  /** World metres covered by one tile */
  flatSize: number
  steepSize: number
  relief?: number
  /** 0..1 share of the photo's own colour; the rest keeps the painted vertex colour */
  natural?: number
  /** Aerial perspective per metre: distant slopes fade toward the horizon colour */
  haze?: number
  /** Also project from below, for cave ceilings and overhangs */
  enclosed?: boolean
}

/**
 * Projects photographed ground and rock onto a mesh from world space (no UV stretching on cliffs).
 * Photos are normalised by their average, so the painted vertex colours keep deciding the hue.
 */
export function applyPhotoGround<T extends THREE.MeshStandardMaterial>(m: T, spec: PhotoGroundSpec): T {
  const tex = (n: string, kind: 'diff' | 'nor') => photoTexture(`/textures/pbr/${n}_${kind}.webp`, kind === 'diff')
  const uniforms = {
    tFlat: { value: tex(spec.flat, 'diff') },
    tSteep: { value: tex(spec.steep, 'diff') },
    tFlatN: { value: tex(spec.flat, 'nor') },
    tSteepN: { value: tex(spec.steep, 'nor') },
    uTile: { value: new THREE.Vector2(1 / spec.flatSize, 1 / spec.steepSize) },
    uRelief: { value: spec.relief ?? 1 },
    uNatural: { value: spec.natural ?? 0.3 },
    uHazeK: { value: spec.haze ?? 0 },
    uHaze: aerialHaze,
  }
  m.map = null
  m.normalMap = null
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = `varying vec3 vPhotoPos; varying vec3 vPhotoNor;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vPhotoPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
      vPhotoNor = mat3(modelMatrix) * objectNormal;`,
    )
    shader.fragmentShader = `
      uniform sampler2D tFlat, tSteep, tFlatN, tSteepN; uniform vec2 uTile; uniform float uRelief, uNatural, uHazeK; uniform vec3 uHaze;
      varying vec3 vPhotoPos; varying vec3 vPhotoNor;
      ${shader.fragmentShader}`
      .replace(
        '#include <map_fragment>',
        `vec3 pn = normalize(vPhotoNor);
        vec3 pw = pow(abs(pn), vec3(4.0));
        vec2 uvF = vPhotoPos.xz * uTile.x;
        vec3 fNear = texture2D(tFlat, uvF).rgb;
        vec3 fFar = texture2D(tFlat, mat2(0.8, -0.6, 0.6, 0.8) * uvF * 0.213).rgb;
        vec3 flatC = mix(fNear, fFar, 0.42);
        vec3 sxC = texture2D(tSteep, vPhotoPos.zy * uTile.y).rgb;
        vec3 szC = texture2D(tSteep, vPhotoPos.xy * uTile.y).rgb;
        ${spec.enclosed ? 'float pwy = pn.y < 0.0 ? pw.y : 0.0; vec3 syC = texture2D(tSteep, vPhotoPos.xz * uTile.y).rgb;' : 'const float pwy = 0.0; const vec3 syC = vec3(0.0);'}
        vec3 steepC = (sxC * pw.x + szC * pw.z + syC * pwy) / (pw.x + pw.z + pwy + 1e-4);
        float photoK = smoothstep(0.60, 0.82, pn.y + (fNear.g - 0.35) * 0.22);
        vec3 avgF = textureLod(tFlat, vec2(0.5), 10.0).rgb + 0.004;
        vec3 avgS = textureLod(tSteep, vec2(0.5), 10.0).rgb + 0.004;
        vec3 raw = mix(steepC, flatC, photoK);
        vec3 even = clamp(mix(steepC / avgS, flatC / avgF, photoK), 0.12, 2.6);
        vec3 paint = diffuseColor.rgb;
        #if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
          paint *= vColor.rgb;
        #endif
        const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
        float paintL = dot(paint, LUMA);
        paint = mix(vec3(paintL), paint, 0.74);
        float rawL = dot(mix(avgS, avgF, photoK), LUMA);
        diffuseColor.rgb = mix(paint * even, raw * clamp(paintL / rawL, 0.6, 1.8), uNatural);`,
      )
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, 1.0 - exp(-distance(vPhotoPos, cameraPosition) * uHazeK));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{
          vec3 nF = texture2D(tFlatN, uvF).xyz * 2.0 - 1.0;
          vec3 nX = texture2D(tSteepN, vPhotoPos.zy * uTile.y).xyz * 2.0 - 1.0;
          vec3 nZ = texture2D(tSteepN, vPhotoPos.xy * uTile.y).xyz * 2.0 - 1.0;
          vec3 bend = photoK * vec3(nF.x, 0.0, nF.y)
            + (1.0 - photoK) * (pw.x * vec3(0.0, nX.y, nX.x) + pw.z * vec3(nZ.x, nZ.y, 0.0));
          normal = normalize((viewMatrix * vec4(normalize(pn + bend * uRelief), 0.0)).xyz) * faceDirection;
        }`,
      )
  }
  m.customProgramCacheKey = () => `photo-ground:${spec.enclosed ?? false}`
  return m
}

/** World-projected photo detail over painted vertex colours, lit by light baked in Blender */
export function projectAndBake(m: THREE.MeshStandardMaterial, ground: PhotoGroundSpec, light: BakeSource): THREE.MeshStandardMaterial {
  applyPhotoGround(m, ground)
  const project = m.onBeforeCompile
  const projectKey = m.customProgramCacheKey()
  applyBakedLight(m, light)
  const bake = m.onBeforeCompile
  const bakeKey = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, renderer) => {
    project.call(m, shader, renderer)
    bake.call(m, shader, renderer)
  }
  m.customProgramCacheKey = () => `${projectKey}|${bakeKey}`
  return m
}
