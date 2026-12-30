import * as THREE from 'three'
import { BUILD_WINDOW } from '../film/buildStages'
import { createFarLand } from '../world/FarLand'
import { HOURS } from '../world/hours'
import { basinWater, createGlows, StreetMirror, townLights, wetStreet, type GlowSpot } from '../world/Night'
import { park } from '../world/Park'
import { photoTexture } from '../world/PhotoAssets'
import { addPanes } from '../world/Windows'
import { BakedWorld, shot, type WorldLoading } from './BakedWorld'

/** Places of the lamps, in Three.js axes */
interface LampFile {
  /** Bollards along the promenade: x, y, z, turn */
  bolar: number[]
  /** Blooms: x, y, z, r, g, b, width in metres, 1 for the park */
  nyala: number[]
}

const PICTURES = '/textures/simpang'
const STREETS = /^BYL_(asphalt|paving|catur|concrete|tegel|jalur|slab)$/

/** Middle of the monument, and how it lies: 9.3 m west and 4.34 m north of the map pin, turned 11.8 degrees clockwise */
const MONUMENT = new THREE.Vector2(3.4, -1.7)
const toMonument = (() => {
  const place = new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(-11.8)).setPosition(-9.3, 4.34, 0)
  // Three.js axes into the Blender file's: x, -z, y
  const axes = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1)
  return place.invert().multiply(axes)
})()

/**
 * Simpang Siaga (Simpang Lima Boyolali) by night: thirteen bronze horses on their rock, the ring road and the promenade,
 * traced from the satellite picture and lit in Blender (see blender/skrip/siaga2.py and siaga_malam.py).
 */
export class SimpangSiagaScene extends BakedWorld {
  private readonly mirror = new StreetMirror(0.06)
  private lamps_: LampFile = { bolar: [], nyala: [] }
  private readonly moving: THREE.ShaderMaterial[] = []
  private letters: THREE.Mesh[] = []

  constructor(renderer: THREE.WebGLRenderer, isMobile: boolean) {
    super(
      {
        model: '/models/simpang-siaga.glb',
        trees: '/models/simpang-pohon.json',
        hour: HOURS.simpang,
        // Down out of the night cloud over the ring road -> along the prow as it closes, Merapi behind it -> the
        // promenade as its lamps come on -> up again over the whole crossing and into the cloud
        shots: [
          shot(0.0, [24, 104, 112], [3, -4, 0], 44),
          shot(0.1, [17, 60, 45], [1, -5, 0.6], 46),
          // Past the roofs of the houses in the east, which leave no room to step back
          shot(0.2, [31, 27, 15], [2.5, 0, 3.6], 46, 0),
          shot(0.42, [29.5, -4, 6.2], [4, 0.4, 5.2], 48, 0),
          shot(0.62, [21.5, -21.5, 3.1], [3.2, -0.6, 3.9], 48),
          shot(0.8, [10.5, -27.5, 2.3], [2.6, 0, 4.4], 47),
          shot(0.92, [32, -34, 17], [-1, 3, 3.8], 47),
          shot(1.0, [58, -72, 84], [2, 6, 0], 48),
        ],
        lightmaps: {
          S_tanah: { url: `${PICTURES}/lm_tanah_kota.webp`, channel: 1, range: 3.2, late: { url: `${PICTURES}/lm_tanah_taman.webp`, range: 3.2 } },
          S_batu: { url: `${PICTURES}/lm_batu_kota.webp`, channel: 1, range: 1.6, late: { url: `${PICTURES}/lm_batu_taman.webp`, range: 8 } },
          S_dinding: { url: `${PICTURES}/lm_dinding_kota.webp`, channel: 1, range: 1.6, late: { url: `${PICTURES}/lm_dinding_taman.webp`, range: 8 } },
          S_kota: { url: `${PICTURES}/lm_kota_kota.webp`, channel: 1, range: 3.2 },
        },
        vertexBaked: new Set(['S_kerb', 'S_tiang', 'S_kuda', 'S_air', 'S_pustaka', 'S_jauh', 'S_luar', 'S_contoh_bolar']),
        vertexRange: {
          S_kerb: [3.2, 3.2],
          S_tiang: [3.2, 3.2],
          S_kuda: [2, 10],
          S_air: [1.6, 12],
          S_pustaka: [3.2, 2.4],
          S_jauh: [3.2],
          S_luar: [3.2],
          S_contoh_bolar: [2.4, 4],
        },
        builds: [
          {
            during: BUILD_WINDOW.worldAi,
            parts: [
              { owners: ['S_batu'], cell: [1.6, 1.1], bands: [[2.4, 0.2, 0.4], [99, 0.4, 0.62]] },
              { owners: ['S_kuda'], cell: [1.1, 1.1], bands: [[99, 0.62, 0.86]] },
              { owners: ['S_huruf'], cell: [1.2, 1.6], bands: [[99, 0.84, 0.96]] },
            ],
            drawing: [
              { owners: ['S_batu'], mode: 'contour', step: 0.9 },
              { owners: ['S_kuda'], mode: 'contour', step: 0.33 },
              { owners: ['S_huruf'], mode: 'edges', step: 0.06 },
            ],
            labels: [
              ['Desain UI', [4.5, 1.2, 8.4], -1],
              ['Database', [2.5, -1.6, 2.6], -1],
              ['Backend', [13.8, -1.6, 5.6]],
              ['Frontend', [14.6, -0.6, 10.2]],
              ['Deploy', [6.4, -4.2, 1.6]],
            ],
          },
        ],
        owner: /^S_[a-z_]+$/,
        // Round the horses; the big trees of the roadside stand close in the north-west
        tour: {
          place: 'worldAi',
          reach: [11, 36],
          upright: 1.45,
          lift: [6, 62],
          tight: [[205, 265, 28, 15], [265, 330, 8, 17], [70, 135, 8, 25]],
          views: [
            { at: [3.5, 5.4, -1], side: 10, lift: 20, away: 28 },
            { at: [1.5, 4.4, 0], side: -24, lift: 11, away: 25 },
            { at: [6, 5.4, 0], side: 40, lift: 10, away: 24 },
            { at: [7, 6, -0.5], side: 82, lift: 11, away: 23 },
            { at: [3.5, 4.6, -1], side: 22, lift: 34, away: 30 },
          ],
        },
        minHeight: 1.5,
      },
      renderer,
      isMobile,
    )
  }

  protected readonly farGroundY = -0.32
  protected readonly captionShift = -0.13
  protected readonly portraitPull = 1.5

  async load(how?: WorldLoading) {
    this.lamps_ = await fetch('/models/simpang-lampu.json').then((r) => r.json() as Promise<LampFile>)
    await super.load(how)
  }

  protected adjust(name: string, m: THREE.MeshStandardMaterial) {
    if (name === 'BYL_grass') m.color.setRGB(0.6, 0.86, 0.46)
    if (name === 'BYL_perunggu') {
      m.color.setRGB(0.34, 0.21, 0.125)
      m.metalness = 0.5
      m.roughness = 0.34
      m.envMapIntensity = 1.5
    }
  }

  protected finish(owner: string, name: string, m: THREE.MeshStandardMaterial) {
    return (owner === 'S_tanah' || owner === 'S_luar') && STREETS.test(name) ? wetStreet(m, this.mirror, name === 'BYL_concrete' ? 0.6 : 1) : m
  }

  protected special(owner: string): THREE.Material | null {
    if (owner !== 'S_air') return null
    const water = basinWater(
      toMonument,
      { north: photoTexture(`${PICTURES}/pantul_utara.webp`, true, false, 4), south: photoTexture(`${PICTURES}/pantul_selatan.webp`, true, false, 4) },
      [1.6, 12],
    )
    this.moving.push(water)
    return water
  }

  /** The lamps around the square, as the bronze sees them */
  protected surroundings(): THREE.Object3D[] {
    const card = (bearing: number, height: number, w: number, h: number, r: number, g: number, b: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide, toneMapped: false }))
      const a = THREE.MathUtils.degToRad(bearing)
      const e = THREE.MathUtils.degToRad(height)
      m.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(10)
      m.lookAt(0, 0, 0)
      return m
    }
    const cards: THREE.Object3D[] = []
    // Flood lights at the foot of the horses: gold from the south, violet and gold from the north, turquoise at the prow
    for (let i = 0; i < 6; i++) {
      cards.push(card(120 + i * 24, -24, 2.2, 1.3, 7, 4.4, 1.5))
      cards.push(card(-62 + i * 22, -24, 2, 1.2, ...((i % 2 ? [6, 3.8, 1.4] : [2.2, 1.1, 6]) as [number, number, number])))
    }
    cards.push(card(88, -16, 1.8, 1.2, 0.3, 4.4, 3))
    // Street lamps and the bollards beyond the kerb
    for (let i = 0; i < 9; i++) cards.push(card(i * 40 + 8, 14, 0.5, 0.35, 9, 10, 11))
    for (let i = 0; i < 36; i++) cards.push(card(i * 10, 1.5, 0.45, 0.3, 4.5, 2.6, 1))
    cards.push(card(140, 24, 0.9, 0.5, 14, 15, 9))
    return cards
  }

  protected onDressed(root: THREE.Object3D) {
    const places = this.lamps_.bolar
    const count = places.length / 4
    const m = new THREE.Matrix4()
    const meshes: THREE.Mesh[] = []
    root.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o)
    })
    for (const mesh of meshes) {
      if (/^BYL_(jendela|kaca_ruko)$/.test((mesh.material as THREE.Material).name)) addPanes(mesh.geometry)
      const name = mesh.name.startsWith('S_contoh') ? mesh.name : (mesh.parent?.name ?? '')
      if (name.startsWith('S_contoh_bolar')) {
        // One bollard, set up all along the promenade
        const many = new THREE.InstancedMesh(mesh.geometry, mesh.material, count)
        for (let i = 0; i < count; i++) {
          const [x, y, z, turn] = places.slice(i * 4, i * 4 + 4)
          many.setMatrixAt(i, m.makeRotationY(turn).setPosition(x, y, z).multiply(mesh.matrixWorld))
        }
        many.name = `${name}:deret`
        many.frustumCulled = false
        mesh.visible = false
        this.scene.add(many)
        this.mirror.add(many)
      } else {
        const copy = this.mirror.add(mesh)
        if (copy && (mesh.material as THREE.Material).name === 'BYL_huruf_putih') this.letters.push(copy)
      }
    }
    const spots: GlowSpot[] = []
    const n = this.lamps_.nyala
    for (let i = 0; i < n.length; i += 8) {
      spots.push({ at: [n[i], n[i + 1], n[i + 2]], colour: [n[i + 3], n[i + 4], n[i + 5]], size: n[i + 6] * 1.5, park: n[i + 7] === 1 })
    }
    for (const glow of [createGlows(spots, 0.85), createGlows(townLights(1500, this.farGroundY), 0.8)]) {
      this.moving.push(glow.material as THREE.ShaderMaterial)
      this.scene.add(glow)
    }
  }

  protected buildFarGround() {
    return createFarLand(this.farGroundY, { grassTo: 330, wet: 0.12 })
  }

  protected animate(elapsed: number, t: number) {
    for (const m of this.moving) {
      m.uniforms.uTime.value = elapsed
      if (m.uniforms.uHigh) m.uniforms.uHigh.value = window.innerHeight * this.renderer.getPixelRatio()
    }
    // Flood lights on the rock while it is built, then the park lamp by lamp out to the last bollard
    const first = THREE.MathUtils.smoothstep(t, 0.02, 0.12) * 20
    const rest = THREE.MathUtils.clamp((t - 0.6) / 0.2, 0, 1)
    park.value.set(MONUMENT.x, MONUMENT.y, first + rest * rest * 175, 7)
    const lettersUp = this.built(0) > 0.97
    for (const l of this.letters) l.visible = lettersUp
  }

  beforeDraw(renderer: THREE.WebGLRenderer) {
    this.mirror.render(renderer, this.camera)
  }
}
