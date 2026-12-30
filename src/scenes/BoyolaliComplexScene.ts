import * as THREE from 'three'
import { createFarLand } from '../world/FarLand'
import { plantGrass } from '../world/Grass'
import type { GroundPlan } from '../world/GroundPlan'
import { HOURS } from '../world/hours'
import { photoTexture } from '../world/PhotoAssets'
import { BUILD_WINDOW } from '../film/buildStages'
import { BakedWorld, shot } from './BakedWorld'
import { aged, WEAR } from './kompleks/surfaces'

/** The light of the ground was baked with the statue in place; the lawn stays sunny until it has been built */
const STATUE = { value: 1 }

/** How the light of the ground was laid out in Blender; must match PETA in blender/skrip/boy_cahaya.py */
const PLAN: GroundPlan = {
  x: [-114, 107, 10, 30],
  y: [-163, 161, -48, 38],
  plot: { box: [-15.6, 15.4, -8.8, 8.8], like: [-6, 20], stands: STATUE },
}
const GROUND_LIGHT = '/textures/boyolali/lm_tanah_sore.webp'

/** Kompleks Kabupaten Boyolali, modelled and light-baked in Blender (see blender/skrip/boyolali_sore.blend). */
export class BoyolaliComplexScene extends BakedWorld {
  constructor(renderer: THREE.WebGLRenderer, isMobile: boolean) {
    super(
      {
        model: '/models/boyolali-kompleks-sore.glb',
        trees: '/models/boyolali-pohon-sore.json',
        hour: HOURS.boyolali,
        // Street, the gate half built -> under "BOYOLALI TERSENYUM" -> beside Gedung Lembu Sora while it goes up -> portrait
        shots: [
          shot(0.0, [22.6, -112, 2.3], [19.2, -82, 6.6], 44),
          shot(0.1, [21.8, -99, 2.9], [18.8, -76, 6.8], 45),
          shot(0.19, [21.2, -80, 5.0], [9, -30, 6], 47),
          shot(0.28, [16, -42, 8], [0.5, -2, 6.4], 47),
          shot(0.38, [10.5, -32, 6], [1.2, 0, 6.8], 48),
          shot(0.52, [0, -31, 7.6], [1.2, 0, 7.2], 48),
          shot(0.66, [-11, -29, 11.5], [1.6, 0, 7.8], 47),
          shot(0.78, [10, -32, 14], [2, 0, 7.8], 43),
          shot(0.9, [25.5, -21, 9.2], [5, -0.4, 10], 40),
          // Up into the cloud, looking back over the compound
          shot(1.0, [47, -58, 62], [6, 14, 22], 46),
        ],
        lightmaps: {
          B_tanah: { url: GROUND_LIGHT, channel: 1, plan: PLAN },
          B_gedung: { url: '/textures/boyolali/lm_gedung_sore.webp', channel: 1 },
          B_gapura: { url: '/textures/boyolali/lm_gapura_sore.webp', channel: 1 },
          Sapi_Badan: { url: '/textures/boyolali/lm_sapi_sore.webp', channel: 0 },
        },
        vertexBaked: new Set(['B_kerb', 'B_huruf', 'B_median', 'B_gapura_besi', 'B_lampu', 'B_menara', 'Sapi_Detail']),
        builds: [
          {
            // Begins while the visitor still sees it through a slot of the computer case
            during: [-0.104, 0.16],
            parts: [
              { owners: ['B_gapura'], cell: [1.5, 1], together: true, bands: [[99, 0.24, 0.66]] },
              { owners: ['B_gapura_besi'], cell: [1.3, 1.3], together: true, bands: [[6, 0.27, 0.47], [99, 0.52, 0.86]] },
            ],
            drawing: [{ owners: ['B_gapura', 'B_gapura_besi'], mode: 'edges', step: 0.45 }],
          },
          {
            during: BUILD_WINDOW.worldWeb,
            parts: [
              { owners: ['Sapi_Badan'], cell: [1.9, 1.3], core: 'semen', bands: [[3.1, -1, -1], [99, 0.4, 0.64]] },
              { owners: ['Sapi_Badan'], cell: [2.3, 1.7], bands: [[3.1, 0.2, 0.4], [99, 0.62, 0.86]] },
              { owners: ['Sapi_Detail'], cell: [1.6, 1.6], bands: [[3.1, 0.32, 0.42], [99, 0.83, 0.96]] },
              { owners: ['B_huruf'], cell: [1, 1.4], bands: [[99, 0.86, 0.97]] },
            ],
            drawing: [{ owners: ['Sapi_Badan'], mode: 'contour', step: 1.1 }],
            labels: [
              ['Desain UI', [-4, -5.5, 9.6]],
              ['Database', [-10.5, -6.5, 1.4], -1],
              ['Backend', [-1, -7.4, 6]],
              ['Frontend', [4.5, -6.6, 9.4]],
              ['Deploy', [10.6, -3.5, 13.6]],
            ],
          },
        ],
        owner: /^(B_[a-z_]+|Sapi_Badan|Sapi_Detail)$/,
        // Round the statue: from its back to the flank, the bell and the face
        tour: {
          place: 'worldWeb',
          reach: [13, 40],
          upright: 1.5,
          lift: [4, 62],
          tight: [[85, 285, 8, 21]],
          views: [
            { at: [-0.5, 7.4, 0], side: -38, lift: 22, away: 30 },
            { at: [-2.5, 5.6, 1], side: -52, lift: 10, away: 25 },
            { at: [0.5, 7.4, 0], side: -8, lift: 11, away: 30 },
            { at: [1.5, 7.8, 0], side: 34, lift: 9, away: 28 },
            { at: [0.5, 7.4, 0], side: 62, lift: 20, away: 31 },
          ],
        },
        minHeight: 1.4,
      },
      renderer,
      isMobile,
    )
  }

  protected readonly portraitPull = 1.62

  /** Evening is near: the street lamps come on one after the other before the camera leaves for the clouds */
  protected lamps(t: number) {
    return THREE.MathUtils.smoothstep(t, 0.62, 0.86)
  }

  protected animate() {
    STATUE.value = THREE.MathUtils.smoothstep(this.built(1), 0.18, 0.6)
  }

  protected wear(name: string) {
    return WEAR[name]
  }

  protected adjust(name: string, m: THREE.MeshStandardMaterial) {
    if (name !== 'Sapi_Badan') return
    m.map = photoTexture('/textures/boyolali/sapi_cat.webp', false, false)
    m.color.setScalar(1)
    m.roughness = 0.55
  }

  protected finish(owner: string, name: string, m: THREE.MeshStandardMaterial) {
    return aged(owner, name, m)
  }

  protected buildFarGround() {
    return createFarLand(this.farGroundY, { wet: 0.03, lawn: '/textures/boyolali/rumput_diff.webp' })
  }

  /** Tufts of grass along the verge of the road and around the statue */
  protected onDressed(root: THREE.Object3D) {
    const cover: THREE.BufferGeometry[] = []
    let ground: THREE.BufferGeometry | null = null
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const name = (o.material as THREE.Material).name
      const inWorld = () => (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld)
      const parent = `${o.name} ${o.parent?.name ?? ''}`
      if (/B_tanah/.test(parent)) {
        if (name === 'BYL_grass') ground = inWorld()
        else cover.push(inWorld())
      } else if (/B_kerb|B_median/.test(parent)) cover.push(inWorld())
    })
    if (!ground) return
    const path = this.files.shots.filter((s) => s.t < 0.95).map((s) => [s.pos.x, s.pos.z] as const)
    this.scene.add(
      plantGrass({
        ground,
        cover,
        path: [...path, [0, 9]],
        reach: this.isMobile ? 30 : 42,
        dense: this.isMobile ? 9 : 16,
        mown: (x, z) => x > -15.6 && x < 15.4 && z > -8.8 && z < 8.8,
        light: GROUND_LIGHT,
        plan: PLAN,
      }),
    )
  }
}
