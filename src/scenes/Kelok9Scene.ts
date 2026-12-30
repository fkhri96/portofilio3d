import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { BUILD_WINDOW } from '../film/buildStages'
import { createRiverMaterial } from '../fx/Falls'
import { ValleyMist } from '../fx/Mist'
import { withAir } from '../world/Hour'
import { gorgeGround } from '../world/GorgeGround'
import { HOURS } from '../world/hours'
import { photoTexture, projectAndBake, type BakeSource } from '../world/PhotoAssets'
import { BakedWorld, shot, type Lightmap } from './BakedWorld'

const LIGHT = '/textures/kelok9'

/**
 * Kelok 9, Lima Puluh Kota, at true size (see blender/skrip/kelok2.py): the flyover and its red arch over the old
 * switchbacks, in a gorge of rainforest with the real mountains around it, out to five kilometres.
 */
export class Kelok9Scene extends BakedWorld {
  private readonly river = createRiverMaterial()
  private readonly mist: ValleyMist

  constructor(renderer: THREE.WebGLRenderer, isMobile: boolean) {
    super(
      {
        model: '/models/kelok-9.glb',
        trees: '/models/kelok-9-pohon.json',
        hour: HOURS.kelok9,
        // One flight: two kilometres down through the cloud -> before the arch while it closes -> round the loops as
        // decks and asphalt arrive -> back under the arch -> away over the river, which leads to the waterfall.
        // Checked against the model with blender/skrip/rute9.py: nothing comes closer than five metres.
        shots: [
          shot(0.0, [0, -1180, 2050], [-10, -40, 0], 38),
          shot(0.08, [18, -790, 930], [-5, -30, 6], 40),
          shot(0.17, [48, -470, 360], [4, -20, 14], 41),
          shot(0.255, [66, -285, 135], [18, -90, 18], 43),
          shot(0.335, [12, -222, 24], [20, -120, 26], 47),
          shot(0.42, [-55, -188, 56], [8, -30, 22], 46),
          shot(0.52, [-112, -90, 88], [2, -5, 22], 46),
          shot(0.62, [-124, 8, 98], [4, -14, 22], 45),
          shot(0.71, [-92, 92, 84], [8, -40, 20], 46),
          shot(0.79, [-34, 30, 46], [8, -110, 16], 49),
          shot(0.85, [-4, -46, 12], [4, -190, 9], 54),
          shot(0.9, [3, -128, 3], [1, -240, -4], 56),
          shot(0.95, [0, -192, -4.5], [-9, -300, -7], 55),
          shot(1.0, [-9, -272, -6], [-22, -390, -8], 52),
        ],
        lightmaps: {
          K_lereng: { url: `${LIGHT}/lm_lereng.webp`, channel: 0 },
          K_jalan: { url: `${LIGHT}/lm_jalan.webp`, channel: 1 },
          K_lama: { url: `${LIGHT}/lm_lama.webp`, channel: 1 },
        },
        vertexBaked: new Set(['K_jauh', 'K_tepi', 'K_pagar', 'K_dek', 'K_marka', 'K_lengkung', 'K_tiang', 'K_lampu', 'K_batu', 'K_talud']),
        builds: [
          {
            during: BUILD_WINDOW.kelok9,
            reach: 6,
            parts: [
              { owners: ['K_tiang'], cell: [9, 5], bands: [[99, 0.2, 0.44]] },
              { owners: ['K_lengkung'], cell: [9, 6], bands: [[99, 0.34, 0.5]] },
              { owners: ['K_dek'], cell: [11, 9], bands: [[99, 0.42, 0.66]] },
              { owners: ['K_jalan'], cell: [11, 9], bands: [[99, 0.6, 0.82]] },
              { owners: ['K_marka'], cell: [11, 9], bands: [[99, 0.72, 0.88]] },
              { owners: ['K_pagar'], cell: [11, 9], bands: [[99, 0.76, 0.93]] },
              { owners: ['K_lampu'], cell: [3, 9], bands: [[99, 0.86, 0.97]] },
            ],
            drawing: [
              { owners: ['K_dek', 'K_tiang'], mode: 'edges', step: 1.6 },
              { owners: ['K_lengkung'], mode: 'edges', step: 3 },
            ],
            labels: [
              ['Desain UI', [77, 25, 47]],
              ['Database', [40, -133, 14]],
              ['Backend', [22, -131, 34], -1],
              ['Frontend', [59, 41, 24]],
              ['Deploy', [104, -17, 40]],
            ],
          },
        ],
        owner: /^K_[a-z]+$/,
        // Above the bends of the road, wide enough to see how they wind; the east slope of the valley is climbed over
        tour: {
          place: 'kelok9',
          reach: [85, 265],
          upright: 1.15,
          lift: [13, 80],
          over: [[32, 142, 48]],
          views: [
            { at: [50, 22, 45], side: -20, lift: 27, away: 215 },
            { at: [42, 18, 88], side: -44, lift: 22, away: 165 },
            { at: [34, 26, 98], side: -14, lift: 16, away: 150 },
            { at: [62, 24, 0], side: -132, lift: 20, away: 165 },
            { at: [52, 20, 48], side: -155, lift: 33, away: 228 },
          ],
        },
        minHeight: -7,
      },
      renderer,
      isMobile,
    )
    this.camera.far = 9000
    this.mist = new ValleyMist(getMaterials().mistPuff, [
      // Down the river, where the flight leaves
      { x: -20, y: 14, z: 455, w: 170, h: 46, alpha: 0.5 },
      { x: 40, y: 34, z: 560, w: 260, h: 64, alpha: 0.6 },
      { x: -90, y: 62, z: 660, w: 340, h: 84, alpha: 0.6 },
      // Up the gorge and against the slopes
      { x: -60, y: 82, z: -430, w: 260, h: 60, alpha: 0.42 },
      { x: 70, y: 118, z: -560, w: 330, h: 78, alpha: 0.5 },
      { x: -260, y: 150, z: -180, w: 240, h: 58, alpha: 0.34 },
      { x: 300, y: 150, z: -120, w: 250, h: 60, alpha: 0.34 },
      { x: 280, y: 165, z: 160, w: 240, h: 56, alpha: 0.3 },
      { x: -300, y: 175, z: 170, w: 250, h: 60, alpha: 0.3 },
    ])
  }

  protected readonly farGround = false
  protected readonly portraitPull = 1.2

  /** The picture may fill the screen once the drone turns back for the arch */
  protected captionEase(t: number): number {
    return 1 - 0.55 * THREE.MathUtils.smoothstep(t, 0.78, 0.9)
  }

  protected special(owner: string): THREE.Material | null {
    return owner === 'K_sungai' ? this.river : null
  }

  /** Photographs projected from three sides, so neither forest nor sprayed concrete stretches on steep ground */
  protected surface(name: string, lm: Lightmap | undefined): THREE.MeshStandardMaterial | null {
    const looks = {
      BYL_kanopi: { color: [0.027, 0.062, 0.006], flat: 'kanopi', steep: 'kanopi', size: 13, relief: 0.8 },
      BYL_talud: { color: [0.21, 0.19, 0.155], flat: 'batu_kali', steep: 'batu_kali', size: 3.4, relief: 1.2 },
      BYL_batu_sungai: { color: [0.22, 0.215, 0.195], flat: 'mossy_rock', steep: 'rock_face_03', size: 3, relief: 1.1 },
    } as const
    // The slopes carry their tint in the vertex colours, stored at 60 % so that it can also brighten
    const k = lm ? 1 / 0.6 : 1
    const light: BakeSource = lm ? { kind: 'map', texture: photoTexture(lm.url, true, false, 4), channel: lm.channel } : { kind: 'vertex' }
    if (name === 'BYL_lereng') {
      const floor = gorgeGround(light)
      floor.color.setRGB(0.085 * k, 0.112 * k, 0.036 * k)
      return floor
    }
    const look = looks[name as keyof typeof looks]
    if (!look) return null
    const m = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: 0.92 })
    m.color.setRGB(look.color[0] * k, look.color[1] * k, look.color[2] * k)
    m.envMapIntensity = 0.2
    return withAir(
      projectAndBake(
        m,
        { flat: look.flat, steep: look.steep, flatSize: look.size, steepSize: look.size, relief: look.relief, natural: 0 },
        light,
      ),
    )
  }

  protected onDressed(root: THREE.Object3D) {
    const river = root.getObjectByName('K_sungai') as THREE.Mesh
    river.geometry.setAttribute('aCat', river.geometry.attributes.color)
    root.traverse((o) => {
      // Shares of concrete and gravel travel in the second UV layer
      if (o instanceof THREE.Mesh && o.geometry.attributes.uv1 && (o.material as THREE.Material).name === 'lembah') o.geometry.setAttribute('aGround', o.geometry.attributes.uv1)
    })
    this.scene.add(this.mist.mesh)
  }

  protected animate(elapsed: number) {
    this.river.uniforms.uTime.value = elapsed
    this.mist.update(elapsed)
  }
}
