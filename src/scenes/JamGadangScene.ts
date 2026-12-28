import * as THREE from 'three'
import { BUILD_WINDOW } from '../film/buildStages'
import { HOURS } from '../world/hours'
import { BakedWorld, shot } from './BakedWorld'

/** Middle of the dial and its distance from the tower axis, as modelled */
const DIAL_Y = 19.05
const DIAL_Z = 1.745

/** Authentic Jam Gadang Bukittinggi clock face (Roman numerals with 'IIII' for 4!) */
function createJamGadangClockTexture(): THREE.CanvasTexture {
  const S = 1024
  const cv = document.createElement('canvas')
  cv.width = S
  cv.height = S
  const x = cv.getContext('2d')!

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
        ],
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
              ['Lahir di Bekasi', [3.6, -3.6, 0.5]],
              ['SD Negeri 3 Mudal', [3.0, -3.0, 4.2]],
              ['SMP Negeri 3 Mojosongo', [2.4, -2.4, 8.6]],
              ['SMK Muhammadiyah Boyolali', [2.2, -2.2, 13.2]],
              ['Universitas Boyolali', [1.8, -1.8, 19.4]],
            ],
          },
        ],
        owner: /^J_[a-z]+$/,
        minHeight: 1.5,
      },
      renderer,
      isMobile,
    )
  }

  protected readonly farGroundY = -0.32

  protected adjust(name: string, m: THREE.MeshStandardMaterial) {
    if (name === 'BYL_jam_muka') m.map = createJamGadangClockTexture()
  }

  /** Four pairs of hands, one per dial, showing the visitor's own time */
  protected onDressed() {
    const material = new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.4, metalness: 0.4 })
    const hourGeo = createClockHandGeo(0.42, 0.055, 0.1)
    const minuteGeo = createClockHandGeo(0.67, 0.038, 0.16)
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
    const shown = THREE.MathUtils.smoothstep(this.built(0), 0.93, 0.96)
    const now = new Date()
    const minutes = now.getMinutes() + now.getSeconds() / 60
    const hours = (now.getHours() % 12) + minutes / 60
    for (const { hour, minute } of this.hands) {
      hour.visible = minute.visible = shown > 0.01
      hour.scale.setScalar(Math.max(shown, 0.01))
      minute.scale.setScalar(Math.max(shown, 0.01))
      hour.rotation.z = (-hours / 12) * Math.PI * 2
      minute.rotation.z = (-minutes / 60) * Math.PI * 2
    }
  }
}
