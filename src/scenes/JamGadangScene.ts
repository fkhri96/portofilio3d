import * as THREE from 'three'
import { BUILD_WINDOW } from '../film/buildStages'
import { EXIT } from '../film/exit'
import { segmentRange, TOTAL_VH } from '../film/journey'
import { HOURS } from '../world/hours'
import { BakedWorld, shot } from './BakedWorld'

/** Middle of the dial and its distance from the tower axis, as modelled */
const DIAL_Y = 19.05
const DIAL_Z = 1.745
/** The dial that looks east, where the camera ends up; the radius takes in its black rim */
const DIAL = { hands: 1, radius: 0.915, frame: new THREE.Matrix4() }
DIAL.frame.makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0)).setPosition(DIAL_Z, DIAL_Y, 0)

export const MINUTE_HAND = { length: 0.67, width: 0.038 }

/** Share of the segment in which the camera goes round the tower; then it makes for the dial */
const ROUND = 1 - (EXIT.approach[1] - EXIT.approach[0] - 10) / ((segmentRange('boyolali').end - segmentRange('boyolali').start) * TOTAL_VH)

/** Authentic Jam Gadang Bukittinggi clock face (Roman numerals with 'IIII' for 4!) */
function createJamGadangClockTexture(size: number): THREE.CanvasTexture {
  const S = 1024
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const x = cv.getContext('2d')!
  x.scale(size / S, size / S)

  const g = x.createRadialGradient(S / 2, S / 2, 40, S / 2, S / 2, S / 2)
  g.addColorStop(0, '#f8f5ea')
  g.addColorStop(0.76, '#eceee4')
  g.addColorStop(1, '#cfd8d2')
  x.fillStyle = g
  x.fillRect(0, 0, S, S)

  x.translate(S / 2, S / 2)
  x.strokeStyle = '#15181c'
  x.fillStyle = '#101317'
  for (const [r, w] of [
    [494, 12],
    [462, 4],
    [300, 3],
    [120, 3],
  ]) {
    x.lineWidth = w
    x.beginPath()
    x.arc(0, 0, r, 0, Math.PI * 2)
    x.stroke()
  }

  for (let i = 0; i < 60; i++) {
    x.save()
    x.rotate((i * Math.PI) / 30)
    const major = i % 5 === 0
    x.fillRect(major ? -5 : -2, -490, major ? 10 : 4, major ? 32 : 26)
    x.restore()
  }

  x.font = '700 128px "Times New Roman", Georgia, serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  const numerals = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
  numerals.forEach((n, i) => {
    x.save()
    x.rotate((i * Math.PI) / 6)
    x.translate(0, -382)
    x.scale(n.length > 3 ? 0.62 : n.length > 2 ? 0.74 : 0.86, 1.02)
    x.fillText(n, 0, 6)
    x.restore()
  })

  x.globalAlpha = 0.45
  x.lineWidth = 3
  for (let i = 0; i < 12; i++) {
    x.save()
    x.rotate((i * Math.PI) / 6)
    x.beginPath()
    x.ellipse(0, -205, 26, 78, 0, 0, Math.PI * 2)
    x.stroke()
    x.restore()
  }

  const tex = new THREE.CanvasTexture(cv)
  tex.flipY = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 16
  return tex
}

/** Traditional ornate wrought-iron Jam Gadang clock hand geometry */
function createClockHandGeo(len: number, w: number, tail: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape()
  s.moveTo(-w * 0.5, -tail)
  s.lineTo(w * 0.5, -tail)
  s.lineTo(w * 0.62, len * 0.12)
  s.lineTo(w * 1.25, len * 0.62)
  s.lineTo(w * 0.35, len * 0.78)
  s.lineTo(0, len)
  s.lineTo(-w * 0.35, len * 0.78)
  s.lineTo(-w * 1.25, len * 0.62)
  s.lineTo(-w * 0.62, len * 0.12)
  s.closePath()
  return new THREE.ExtrudeGeometry(s, {
    depth: 0.03,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 1,
  })
}

/** Jam Gadang and its square in Bukittinggi at true size, modelled and light-baked in Blender (see blender/skrip/jam_run.py). */
export class JamGadangScene extends BakedWorld {
  private readonly hands: { hour: THREE.Mesh; minute: THREE.Mesh }[] = []
  /** Turns the minute hand has made on top of the time of day, 0 to 1 */
  private turned = 0

  constructor(renderer: THREE.WebGLRenderer, isMobile: boolean) {
    super(
      {
        model: '/models/jam-gadang-bukittinggi.glb',
        trees: '/models/jam-gadang-pohon.json',
        hour: HOURS.jamGadang,
        // The whole drawing -> beside the walls as they rise -> level with the dials -> back over the town
        shots: [
          shot(0.0, [6, -32, 2], [0, 0, 9.8], 50),
          shot(0.17, [11.5, -29, 2.8], [0, 0, 8.8], 50),
          shot(0.31, [17.5, -24, 6.5], [0, 0, 10.6], 49),
          shot(0.43, [19, -15, 13.5], [0, 0, 14.6], 48),
          shot(0.53, [16, -9, 20], [0, 0, 19.2], 47),
          shot(0.66, [26, -3, 20], [0, 0, 16.4], 46),
          shot(0.82, [31, 9, 20], [0, 0, 13.8], 46),
          shot(1.0, [30, 17.5, 21.5], [0, 0, 14.2], 46),
        ].map((s) => ({ ...s, t: s.t * ROUND })),
        lightmaps: {
          J_menara: { url: '/textures/jamgadang/lm_jamgadang.webp', channel: 1 },
          J_tanah: { url: '/textures/jamgadang/lm_pelataran.webp', channel: 1 },
        },
        vertexBaked: new Set([
          'J_detail', 'J_langkan', 'J_atap', 'J_pagar', 'J_kerb', 'J_jam', 'J_besi', 'J_rel', 'J_kota', 'J_jauh',
        ]),
        builds: [
          {
            during: BUILD_WINDOW.boyolali,
            parts: [
              { owners: ['J_menara'], cell: [0.95, 0.6], core: 'bata', bands: [[4.7, -1, -1], [99, 0.4, 0.64]] },
              { owners: ['J_menara'], cell: [1.5, 1.2], bands: [[4.7, 0.2, 0.39], [99, 0.62, 0.84]] },
              { owners: ['J_langkan'], cell: [1.4, 1.2], bands: [[99, 0.28, 0.42]] },
              { owners: ['J_detail'], cell: [1.3, 1.2], bands: [[4.7, 0.3, 0.42], [21.9, 0.66, 0.87], [99, 0.86, 0.97]] },
              { owners: ['J_atap', 'J_besi'], cell: [1.2, 1.1], bands: [[99, 0.84, 0.97]] },
              { owners: ['J_jam'], cell: [4, 4], bands: [[99, 0.8, 0.9]] },
            ],
            drawing: [
              { owners: ['J_menara', 'J_atap'], mode: 'edges', step: 0.32 },
              { owners: ['J_detail'], mode: 'edges', step: 0.75 },
            ],
            // The tower stands for the owner's life so far: birth at its foot, then school storey by storey
            labels: [
              ['Lahir di Bekasi', [4.4, 0, 0.7], 0],
              ['SD Negeri 3 Mudal', [3.5, 0, 4.2], 0],
              ['SMP Negeri 3 Mojosongo', [2.8, 0, 8.6], 0],
              ['SMK Muhammadiyah Boyolali', [2.6, 0, 13.2], 0],
              ['Universitas Boyolali', [2.3, 0, 19.4], 0],
            ],
          },
        ],
        owner: /^J_[a-z]+$/,
        // Up the tower, storey by storey
        namesUntil: 0.8,
        tour: {
          place: 'boyolali',
          reach: [9, 36],
          upright: 1.35,
          lift: [2, 62],
          views: [
            { at: [0, 5, 0], side: 30, lift: 6, away: 19 },
            { at: [0, 6, 0], side: 54, lift: 8, away: 17 },
            { at: [0, 9.5, 0], side: 38, lift: 6, away: 17 },
            { at: [0, 13, 0], side: 62, lift: 4, away: 17 },
            { at: [0, 16, 0], side: 38, lift: 12, away: 25 },
          ],
        },
        minHeight: 1.5,
      },
      renderer,
      isMobile,
    )
  }

  protected readonly farGroundY = -0.32

  protected adjust(name: string, m: THREE.MeshStandardMaterial) {
    if (name === 'BYL_jam_muka') m.map = createJamGadangClockTexture(this.isMobile ? 1024 : 2048)
  }

  /** Four pairs of hands, one per dial, showing the visitor's own time */
  protected onDressed() {
    const material = new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.4, metalness: 0.4 })
    const hourGeo = createClockHandGeo(0.42, 0.055, 0.1)
    const minuteGeo = createClockHandGeo(MINUTE_HAND.length, MINUTE_HAND.width, 0.16)
    for (let i = 0; i < 4; i++) {
      const face = new THREE.Group()
      face.rotation.y = (i * Math.PI) / 2
      const hour = new THREE.Mesh(hourGeo, material)
      const minute = new THREE.Mesh(minuteGeo, material)
      hour.position.set(0, DIAL_Y, DIAL_Z)
      minute.position.set(0, DIAL_Y, DIAL_Z + 0.045)
      face.add(hour, minute)
      this.scene.add(face)
      this.hands.push({ hour, minute })
    }
  }

  protected animate() {
    this.pointHands()
  }

  private pointHands() {
    const shown = THREE.MathUtils.smoothstep(this.built(0), 0.93, 0.96)
    const now = new Date()
    const minutes = now.getMinutes() + now.getSeconds() / 60 + this.turned * 60
    const hours = (now.getHours() % 12) + minutes / 60
    for (const { hour, minute } of this.hands) {
      hour.visible = minute.visible = shown > 0.01
      hour.scale.setScalar(Math.max(shown, 0.01))
      minute.scale.setScalar(Math.max(shown, 0.01))
      hour.rotation.z = (-hours / 12) * Math.PI * 2
      minute.rotation.z = (-minutes / 60) * Math.PI * 2
    }
  }

  /** The frame of the dial the camera ends up at: x to the right of whoever looks at it, z towards them */
  get dial(): THREE.Matrix4 {
    return DIAL.frame
  }

  /** Where the minute hand stands by the time of day, clockwise from the top */
  get minuteAngle(): number {
    const now = new Date()
    return ((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2
  }

  private readonly to = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), look: new THREE.Vector3(), centre: new THREE.Vector3() }

  /**
   * Leaves the way round the tower and goes straight up to the dial, until it fills the height of the screen (or the
   * width of an upright one). Call after `update`.
   * @param near 0..1 from the last view over the town to the dial
   * @param turn 0..1 one turn of the minute hand, during which the camera only drifts a little closer
   * @returns pixels of the window per metre on the dial
   */
  approach(near: number, turn: number, elapsed: number): number {
    if (turn !== this.turned) {
      this.turned = turn
      this.pointHands()
    }
    const { camera: cam, to } = this
    const w = window.innerWidth
    const h = window.innerHeight
    if (near <= 0) return 0
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)
    const last = Math.max(DIAL.radius / (0.88 * half), DIAL.radius / (0.92 * half * (w / Math.max(1, h)))) / (1 + 0.07 * THREE.MathUtils.smoothstep(turn, 0, 1))
    to.centre.setFromMatrixPosition(DIAL.frame)
    to.dir.subVectors(cam.position, to.centre)
    const first = to.dir.length()
    // Equal steps look equally fast only if each covers the same share of what is left
    const away = Math.exp(THREE.MathUtils.lerp(Math.log(first), Math.log(last), THREE.MathUtils.smootherstep(near, 0, 1)))
    const straight = THREE.MathUtils.smoothstep(near, 0, 0.82)
    to.dir.normalize().lerp(new THREE.Vector3(1, 0, 0), straight).normalize()
    to.pos.copy(to.centre).addScaledVector(to.dir, away)
    to.look.set(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(first).add(cam.position).lerp(to.centre, THREE.MathUtils.smoothstep(near, 0, 0.55))
    cam.position.copy(to.pos)
    cam.lookAt(to.look)
    const view = cam.view
    if (view?.enabled) {
      const rest = 1 - THREE.MathUtils.smoothstep(near, 0, 0.6)
      cam.setViewOffset(w, h, view.offsetX * rest, view.offsetY * rest, w, h)
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    this.follow(elapsed)
    return h / 2 / (half * away)
  }
}
