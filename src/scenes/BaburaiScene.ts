import * as THREE from 'three'
import { createFallsMaterial, createSpray, ForestPool } from '../fx/Falls'
import { hour, withAir } from '../world/Hour'
import { HOURS } from '../world/hours'
import { photoTexture, projectAndBake } from '../world/PhotoAssets'
import { BakedWorld, shot, type Lightmap, type WorldLoading } from './BakedWorld'
import { HandsetStage } from './pool/HandsetStage'

/** Share of the segment after which the camera leaves the pool and flies through the water */
const DIVE = 0.7

const smoothstep = THREE.MathUtils.smoothstep

/** Air Terjun Baburai, Padang Pariaman, modelled and light-baked in Blender (see blender/skrip/air_run.py). */
export class BaburaiScene extends BakedWorld {
  private readonly falls = createFallsMaterial()
  private readonly rock = new Map<string, THREE.Material>()
  private readonly spray: ReturnType<typeof createSpray>
  private pool: ForestPool | null = null
  private readonly white = new THREE.Color().setRGB(0.95, 0.98, 0.94)
  /** The stone with the phone on it, drawn sharp in front of the place */
  readonly stage: HandsetStage
  /** Where the visitor is on the stretch of the phone, see film/handset.ts */
  walked = -Infinity

  constructor(renderer: THREE.WebGLRenderer, private readonly mobile: boolean) {
    super(
      {
        model: '/models/air-terjun-baburai.glb',
        trees: '/models/air-terjun-pohon.json',
        hour: HOURS.baburai,
        // Drone high over the rainforest -> down along the river -> across the pool -> through the falls into the cave
        shots: [
          shot(0.0, [26, -138, 70], [0, 8, 16], 46),
          shot(0.18, [12, -92, 50], [0, -6, 8], 44),
          shot(0.38, [-1, -52, 21], [0, -4, 6.6], 44),
          shot(0.55, [-1.6, -29, 5.4], [0, -2, 6.6], 48),
          shot(DIVE, [0.8, -20.4, 2.8], [0, -2, 5.6], 50),
          shot(0.87, [-0.2, -7.4, 2.1], [-0.2, 2, 2.7], 52),
          shot(1.0, [-0.35, 2.4, 1.9], [-0.35, 9, 1.8], 54),
        ],
        lightmaps: {
          B_tebing: { url: '/textures/baburai/lm_tebing.webp', channel: 0 },
          B_tanah: { url: '/textures/baburai/lm_tanah.webp', channel: 0 },
          B_batu: { url: '/textures/baburai/lm_batu.webp', channel: 0 },
        },
        vertexBaked: new Set(['B_kanopi', 'B_rambat', 'B_pisang', 'B_batang']),
        owner: /^B_[a-z]+$/,
        names: [
          ['Map', [4.4, 0.4, 11.6]],
          ['Air terjun', [1.2, -1, 8.6]],
          ['Gudang Supri', [5.4, -4.6, 1.3]],
          ['Bengkel Garo', [-4.8, -1.4, 3.1], -1],
        ],
        namesUntil: 0.66,
        // In front of the cliff, over the pool
        tour: {
          place: 'worldRoblox',
          reach: [10, 26],
          upright: 1.2,
          lift: [8, 46],
          side: [-42, 40],
          tight: [[28, 60, 12, 12]],
          // The tree on the left bank
          over: [[-38, -17, 24]],
          views: [
            { at: [0, 7, 3], side: 4, lift: 26, away: 25 },
            { at: [0, 6, 0], side: 6, lift: 9, away: 17 },
            { at: [2.5, 3, 4], side: 26, lift: 14, away: 15 },
            { at: [-2.2, 3.4, 2.4], side: -30, lift: 33, away: 14 },
          ],
        },
        minHeight: 1.1,
      },
      renderer,
      mobile,
    )
    this.stage = new HandsetStage(renderer)
    this.spray = createSpray(mobile ? 16 : 30, new THREE.Vector3(0, 0, 2.7), 2.3, 3.4)
  }

  async load(how?: WorldLoading) {
    await super.load(how)
    await this.stage.load().catch((err) => console.error('HP di tepi kolam gagal dimuat.', err))
  }

  protected steer(dt: number, pointerX: number, pointerY: number) {
    this.stage.update(this.walked, dt, this.camera, pointerX, pointerY)
  }

  protected readonly farGround = false
  protected readonly portraitPull = 1.25

  /** The caption lets go of the picture as the camera heads for the water */
  protected captionEase(t: number) {
    return 1 - smoothstep(t, DIVE - 0.06, DIVE + 0.1)
  }

  protected special(owner: string, lm: Lightmap | undefined): THREE.Material | null {
    if (owner === 'B_jatuh') return this.falls
    if (owner === 'B_kanopi') return this.canopy()
    if (!lm) return null
    let m = this.rock.get(owner)
    if (!m) {
      m = this.wetRock(lm)
      this.rock.set(owner, m)
    }
    return m
  }

  /** Painted basalt and moss, detailed with photographed rock and lit by the baked map */
  private wetRock(lm: Lightmap): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })
    m.color.setRGB(0.70, 0.84, 0.62)
    m.envMapIntensity = 0.3
    return withAir(
      projectAndBake(
        m,
        { flat: 'mossy_rock', steep: 'cliff_side', flatSize: 2.4, steepSize: 4.6, relief: 1.25, natural: 0.05 },
        { kind: 'map', texture: photoTexture(lm.url, true, false, 4), channel: lm.channel },
      ),
    )
  }

  /** Photographed-from-above treetops, projected from three sides so steep valley walls stay leafy */
  private canopy(): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 })
    m.color.setRGB(0.062, 0.15, 0.014)
    m.envMapIntensity = 0.2
    return withAir(
      projectAndBake(m, { flat: 'kanopi', steep: 'kanopi', flatSize: 9, steepSize: 9, relief: 0.8, natural: 0 }, { kind: 'vertex' }),
    )
  }

  protected onDressed(root: THREE.Object3D) {
    const find = (name: string) => root.getObjectByName(name) as THREE.Mesh
    const falls = find('B_jatuh')
    falls.geometry.setAttribute('aCat', falls.geometry.attributes.color)
    falls.renderOrder = 2
    const still = find('B_air')
    const river = find('B_sungai')
    const small = this.scene.children.flatMap((c) => c.children).filter((o) => o.name.startsWith('semak') || o.parent?.name === 'pakis')
    this.pool = new ForestPool(still, river, () => [this.spray, ...small], this.mobile)
    still.removeFromParent()
    river.removeFromParent()
    this.scene.add(this.pool.group, this.spray)
  }

  protected animate(elapsed: number, t: number) {
    this.falls.uniforms.uTime.value = elapsed
    this.spray.material.uniforms.uTime.value = elapsed
    this.pool?.update(elapsed)
    // Inside the curtain the air itself is white with water
    const inside = Math.exp(-(((this.camera.position.z - 2.4) / 1.15) ** 2)) * smoothstep(t, DIVE, DIVE + 0.08)
    hour.uAirK.value.x += inside * 0.55
    hour.uAirColor.value.lerp(this.white, Math.min(1, inside * 1.6))
  }
}
