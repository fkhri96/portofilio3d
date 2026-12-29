import * as THREE from 'three'
import { photoTexture } from '../../world/PhotoAssets'

/** How far each picture light on the photo wall is on, 0 to 1: certificate, polaroids, portrait */
export const pictureLights = { value: new THREE.Vector3() }

/** How far the lamps at the desk are on, 0 to 1: strip under the shelf with the bar on the monitor, desk lamp, displays */
export const deskLights = { value: new THREE.Vector3(1, 1, 1) }

interface Spec {
  /** Texture basename in /textures/kamar, or an absolute path without suffix */
  tex?: string
  nor?: boolean | string
  color?: [number, number, number]
  rough?: number
  metal?: number
  normal?: number
}

/** Looks for every material name used by blender/kamar.py */
const SPECS: Record<string, Spec> = {
  dinding: { tex: '/textures/pbr/painted_plaster_wall', nor: true, color: [0.42, 0.62, 1.02], rough: 0.86, normal: 1.5 },
  plafon: { color: [0.62, 0.62, 0.62], rough: 0.95 },
  lantai: { tex: 'lantai', nor: true, color: [0.62, 0.54, 0.5], rough: 0.42 },
  meja: { tex: 'walnut', nor: true, color: [0.98, 0.9, 0.84], rough: 0.4, normal: 0.8 },
  meja_gelap: { tex: 'walnut', nor: true, color: [0.17, 0.155, 0.15], rough: 0.34, normal: 0.7 },
  grafit: { color: [0.085, 0.088, 0.095], rough: 0.42 },
  tombol: { color: [0.04, 0.042, 0.048], rough: 0.5 },
  kayu_tua: { tex: 'walnut', nor: true, color: [0.36, 0.33, 0.32], rough: 0.45, normal: 0.8 },
  gorden: { tex: 'linen', nor: true, color: [1.5, 1.04, 0.66], rough: 1, normal: 0.8 },
  karpet: { tex: 'karpet', nor: true, color: [2.2, 2.6, 3.6], rough: 1 },
  alas: { tex: 'wol', nor: true, color: [0.3, 0.32, 0.36], rough: 0.95 },
  hitam: { color: [0.018, 0.019, 0.022], rough: 0.5 },
  hitam_kilap: { color: [0.012, 0.012, 0.015], rough: 0.2 },
  logam: { color: [0.55, 0.56, 0.58], rough: 0.32, metal: 1 },
  kuningan: { color: [0.72, 0.5, 0.22], rough: 0.3, metal: 1 },
  enamel: { color: [0.8, 0.77, 0.7], rough: 0.45 },
  putih: { color: [0.74, 0.74, 0.72], rough: 0.5 },
  biru: { color: [0.03, 0.12, 0.5], rough: 0.24 },
  kopi: { color: [0.045, 0.022, 0.012], rough: 0.12 },
  kertas: { color: [0.75, 0.72, 0.66], rough: 0.95 },
  kertas_foto: { color: [0.905, 0.879, 0.823], rough: 0.75 },
  piringan: { color: [0.012, 0.012, 0.013], rough: 0.28 },
  kusen: { color: [0.03, 0.032, 0.036], rough: 0.42 },
  pensil: { color: [0.62, 0.36, 0.08], rough: 0.5 },
  buku1: { color: [0.07, 0.13, 0.32], rough: 0.7 },
  buku2: { color: [0.46, 0.42, 0.36], rough: 0.75 },
  buku3: { color: [0.3, 0.09, 0.07], rough: 0.7 },
  modern_arm_chair_01_legs: { tex: 'kursi_kayu', nor: true, rough: 0.5 },
  modern_arm_chair_01_pillow: { tex: 'kursi_kulit', nor: true, color: [1.4, 1.3, 1.25], rough: 0.4 },
  potted_plant_02_leaves: { tex: 'daun', nor: true, rough: 0.5 },
  potted_plant_02_pot: { tex: 'pot', rough: 0.8 },
  potted_plant_04: { tex: 'sukulen', rough: 0.6 },
  book_encyclopedia_set_01_cover: { tex: 'buku', rough: 0.55 },
  book_encyclopedia_set_01_paper: { tex: 'kertas', rough: 0.95 },
  desk_lamp_arm_01: { tex: 'lampu', color: [0.32, 0.34, 0.4], rough: 0.34 },
  alarm_clock_01: { tex: 'jam', rough: 0.35 },
  Camera_01_body: { tex: 'kamera', rough: 0.5 },
  Camera_01_lens_body: { tex: 'lensa', rough: 0.4 },
  Camera_01_lens: { color: [0.01, 0.012, 0.02], rough: 0.06 },
  Camera_01_strap: { tex: 'tali', rough: 0.8 },
}

const path = (t: string, kind: 'diff' | 'nor') => `${t.startsWith('/') ? t : `/textures/kamar/${t}`}_${kind}.webp`

export function roomSurface(name: string): THREE.MeshStandardMaterial {
  const s = SPECS[name] ?? { color: [0.3, 0.3, 0.3] }
  const m = new THREE.MeshStandardMaterial({ name, roughness: s.rough ?? 0.7, metalness: s.metal ?? 0 })
  if (s.color) m.color.setRGB(...s.color)
  if (s.tex) {
    m.map = photoTexture(path(s.tex, 'diff'), true)
    if (s.nor) {
      m.normalMap = photoTexture(path(s.tex, 'nor'), false)
      m.normalScale.setScalar(s.normal ?? 1)
    }
  }
  return m
}

/** Bulb of the desk lamp */
const LAMP_AT = '1.73, 1.47, 0.27'

/** Key travel of the modelled keyboard, 0 up to 1 fully pressed */
export interface SpillUniforms {
  uKeyDown: { value: Float32Array }
}

/**
 * `night` is the room with every lamp at the desk on, `moon` the same room with all of them out, `desk` how much each of
 * them gives (one colour channel per lamp). Vertex light sits in COLOR_0 (night), COLOR_1 (picture lights) and COLOR_2 (moon).
 */
export type RoomBake = { kind: 'map'; night: THREE.Texture; gallery: THREE.Texture; moon: THREE.Texture; desk: THREE.Texture } | { kind: 'vertex' }

/**
 * Diffuse light comes from Cycles bakes: the room at night, and the picture lights on their own with one light per colour
 * channel, so each can be switched without baking again. While the lamps at the desk come on, the picture runs from the
 * room in moonlight to the room at night, at every point by the share of the lamps that light it. 2.4 is the brightness
 * the bakes store as white.
 * `leastShine` is what is left of the reflections where no light falls.
 */
export function bindBakedRoomMaterial(
  m: THREE.MeshStandardMaterial,
  bake: RoomBake,
  keys?: SpillUniforms,
  leastShine = 0.3,
): THREE.MeshStandardMaterial {
  if (bake.kind === 'map') {
    m.lightMap = bake.night
  } else {
    m.vertexColors = true
  }
  const map = bake.kind === 'map'
  const night = map ? 'texture2D(lightMap, vLightMapUv).rgb' : 'vColor.rgb'
  const gallery = map ? 'texture2D(tGallery, vLightMapUv).rgb' : 'vGallery'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLamps = pictureLights
    shader.uniforms.uDesk = deskLights
    if (bake.kind === 'map') {
      shader.uniforms.tGallery = { value: bake.gallery }
      shader.uniforms.tMoon = { value: bake.moon }
      shader.uniforms.tDesk = { value: bake.desk }
    } else
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 color_1, color_2;\nvarying vec3 vGallery, vMoon, vEach;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vGallery = color_1.rgb;
           vMoon = color_2.rgb;
           // The small things carry no bake per lamp: the nearer a lamp, the larger its share
           vec3 here = (modelMatrix * vec4(position, 1.0)).xyz;
           vec3 a = here - vec3(clamp(here.x, 0.13, 1.65), 1.78, 0.21);
           vec3 b = here - vec3(${LAMP_AT});
           vec3 c = here - vec3(0.70, 1.12, 0.32);
           vEach = vec3(3.0, 3.5, 0.8) / (0.02 + vec3(dot(a, a), dot(b, b), dot(c, c)));`,
        )
    if (keys) {
      shader.uniforms.uKeyDown = keys.uKeyDown
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 uv2;\nuniform float uKeyDown[96];\nvarying float vKey;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vKey = uKeyDown[int(uv2.x * 128.0 + 0.5)];
           transformed.y -= vKey * 0.0019;`,
        )
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vKey;')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           float legend = smoothstep(0.35, 0.95, texture2D(map, vMapUv).r);
           totalEmissiveRadiance += vec3(0.16, 0.42, 1.0) * (vKey * vKey * 1.3 + legend * (0.25 + vKey * 3.0));`,
        )
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uLamps, uDesk;\n${map ? 'uniform sampler2D tGallery, tMoon, tDesk;' : 'varying vec3 vGallery, vMoon, vEach;'}`)
      .replace('#include <color_fragment>', '')
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          vec3 room = ${night};
          if (uDesk.x + uDesk.y + uDesk.z < 2.995) {
            vec3 each = ${map ? 'texture2D(tDesk, vLightMapUv).rgb' : 'vEach'};
            vec3 moon = ${map ? 'texture2D(tMoon, vLightMapUv).rgb' : 'vMoon'};
            room = mix(moon, room, dot(each, uDesk) / (dot(each, vec3(1.0)) + 1e-4));
          }
          vec3 bakedLight = (room + dot(${gallery}, uLamps) * vec3(1.0, 0.8, 0.57)) * 2.4;
          float lum = dot(bakedLight, vec3(0.3, 0.5, 0.2));
          reflectedLight.indirectDiffuse = bakedLight * material.diffuseColor;
          reflectedLight.indirectSpecular *= mix(${leastShine.toFixed(2)}, 1.0, smoothstep(0.0, 0.35, lum));
        }`,
      )
  }
  m.customProgramCacheKey = () => `kamar:${bake.kind}:${keys ? 'tombol' : ''}:${leastShine}`
  return m
}
