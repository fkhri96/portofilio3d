import * as THREE from 'three'
import { progressOf } from '../film/journey'
import { BOYOLALI_SITES } from '../world/Terrain'

/** Re-export for any modules inspecting site positions */
export const ISLAND_POS = BOYOLALI_SITES

interface CamKeyframe {
  p: number
  pos: THREE.Vector3
  look: THREE.Vector3
  fov: number
  /** Horizontal offset (-1..1): positive frames landmark on the RIGHT (text on LEFT) */
  offsetX: number
}

/**
 * Geographically ordered cinematic camera rail:
 * 01 Kamar -> 02 Gapura Kab. Boyolali -> 03 Simpang Lima Boyolali -> 04 Gua Merapi ->
 * 05 Peta 3D Jawa–Sumatera -> 06 Kelok 9 Sumbar -> 07 Air Terjun Lembah Anai Padang ->
 * 08 Jam Gadang & Latar Belakang -> 09 Pendopo Bukit Senja (Kontak)
 */
const KEYFRAMES: CamKeyframe[] = [
  // 01 — Start anchor (behind Kamar monitor portal)
  {
    p: 0.0,
    pos: new THREE.Vector3(4.0, 8.2, 6.0),
    look: new THREE.Vector3(14.0, 5.4, -32.0),
    fov: 42,
    offsetX: 0.15,
  },

  // 02 — Gapura Kabupaten Boyolali ("BOYOLALI TERSENYUM") + Patung Sapi Ndhekem Raksasa Boyolali
  {
    p: progressOf('worldWeb', 0.12),
    pos: new THREE.Vector3(6.2, 5.2, -9.5),
    look: new THREE.Vector3(15.5, 5.2, -32.0),
    fov: 45,
    offsetX: 0.14,
  },
  {
    p: progressOf('worldWeb', 0.52),
    pos: new THREE.Vector3(16.5, 5.8, -9.0),
    look: new THREE.Vector3(18.5, 4.8, -35.5),
    fov: 44,
    offsetX: 0.14,
  },
  {
    p: progressOf('worldWeb', 0.88),
    pos: new THREE.Vector3(24.5, 6.6, -15.0),
    look: new THREE.Vector3(28.5, 4.2, -40.5),
    fov: 43,
    offsetX: 0.15,
  },

  // 03 — Simpang Siaga / Simpang Lima Boyolali (Patung Kuda Arjuna Wiwaha · Proyek 2 Asisten Belajar AI)
  {
    p: progressOf('worldAi', 0.14),
    pos: new THREE.Vector3(-2.5, 5.8, -64.5),
    look: new THREE.Vector3(-16.0, 5.4, -86.0),
    fov: 42,
    offsetX: -0.15,
  },
  {
    p: progressOf('worldAi', 0.58),
    pos: new THREE.Vector3(-22.5, 6.2, -64.2),
    look: new THREE.Vector3(-15.8, 5.8, -86.0),
    fov: 40,
    offsetX: -0.16,
  },
  {
    p: progressOf('worldAi', 0.88),
    pos: new THREE.Vector3(-31.0, 10.6, -66.5),
    look: new THREE.Vector3(-16.0, 4.9, -86.0),
    fov: 43,
    offsetX: -0.16,
  },

  // 04–05 — Anchor across RouteMapScene (`routeMap`) -> landing onto Kelok 9 Sumatera Barat
  {
    p: progressOf('routeMap', 0.92),
    pos: new THREE.Vector3(3.5, 22.0, -118.0),
    look: new THREE.Vector3(14.0, 8.8, -152.0),
    fov: 46,
    offsetX: 0.14,
  },

  // 06 — Jembatan Layang HD Kelok 9 (Sumatera Barat · Gerbang Ranah Minang)
  {
    p: progressOf('kelok9', 0.16),
    pos: new THREE.Vector3(3.2, 20.5, -121.0),
    look: new THREE.Vector3(14.0, 8.5, -152.0),
    fov: 46,
    offsetX: 0.15,
  },
  {
    p: progressOf('kelok9', 0.58),
    pos: new THREE.Vector3(15.5, 19.2, -120.5),
    look: new THREE.Vector3(14.0, 8.6, -152.5),
    fov: 44,
    offsetX: 0.15,
  },
  {
    p: progressOf('kelok9', 0.92),
    pos: new THREE.Vector3(27.5, 17.8, -124.5),
    look: new THREE.Vector3(13.5, 8.2, -153.0),
    fov: 45,
    offsetX: 0.15,
  },

  // 07 — Anchor across SumatraMountainScene (`worldRoblox` + `bridge`) -> landing cleanly at Jam Gadang
  {
    p: progressOf('bridge', 0.92),
    pos: new THREE.Vector3(3.5, 9.5, -255.0),
    look: new THREE.Vector3(12.2, 11.4, -284.0),
    fov: 46,
    offsetX: 0.15,
  },

  // 08 — Pelataran Menara Jam Gadang (`jam-gadang.glb`) & Gardu Pandang menghadap Gunung Sumatera / Merapi
  {
    p: progressOf('boyolali', 0.18),
    pos: new THREE.Vector3(4.0, 9.4, -255.5),
    look: new THREE.Vector3(12.2, 11.4, -284.0),
    fov: 46,
    offsetX: 0.15,
  },
  {
    p: progressOf('boyolali', 0.85),
    pos: new THREE.Vector3(21.5, 10.0, -257.0),
    look: new THREE.Vector3(12.0, 12.2, -284.0),
    fov: 45,
    offsetX: 0.16,
  },
  {
    p: 1.0,
    pos: new THREE.Vector3(22.0, 10.0, -257.5),
    look: new THREE.Vector3(12.0, 12.2, -284.0),
    fov: 45,
    offsetX: 0.16,
  },
]

export class CameraTrack {
  private readonly posCurve: THREE.CatmullRomCurve3
  private readonly lookCurve: THREE.CatmullRomCurve3
  private readonly targetPos = new THREE.Vector3()
  private readonly targetLook = new THREE.Vector3()
  private readonly currentPos = new THREE.Vector3()
  private readonly currentLook = new THREE.Vector3()
  private readonly forwardVec = new THREE.Vector3()
  private readonly sideVec = new THREE.Vector3()
  private initialized = false

  constructor() {
    this.posCurve = new THREE.CatmullRomCurve3(
      KEYFRAMES.map((k) => k.pos),
      false,
      'catmullrom',
      0.4,
    )
    this.lookCurve = new THREE.CatmullRomCurve3(
      KEYFRAMES.map((k) => k.look),
      false,
      'catmullrom',
      0.4,
    )
  }

  private sampleProgressToU(progress: number): { u: number; fov: number; offsetX: number } {
    const p = Math.min(1, Math.max(0, progress))
    const lastIdx = KEYFRAMES.length - 1
    for (let i = 0; i < lastIdx; i++) {
      const a = KEYFRAMES[i]
      const b = KEYFRAMES[i + 1]
      if (p >= a.p && p <= b.p) {
        const span = Math.max(1e-6, b.p - a.p)
        const local = (p - a.p) / span
        const smooth = local * local * (3 - 2 * local)
        return {
          u: (i + smooth) / lastIdx,
          fov: THREE.MathUtils.lerp(a.fov, b.fov, smooth),
          offsetX: THREE.MathUtils.lerp(a.offsetX, b.offsetX, smooth),
        }
      }
    }
    return {
      u: 1,
      fov: KEYFRAMES[lastIdx].fov,
      offsetX: KEYFRAMES[lastIdx].offsetX,
    }
  }

  update(
    camera: THREE.PerspectiveCamera,
    progress: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    isPortrait: boolean,
  ) {
    const { u, fov, offsetX } = this.sampleProgressToU(progress)
    this.posCurve.getPoint(u, this.targetPos)
    this.lookCurve.getPoint(u, this.targetLook)

    this.forwardVec.subVectors(this.targetLook, this.targetPos).normalize()
    this.sideVec.crossVectors(this.forwardVec, THREE.Object3D.DEFAULT_UP).normalize()
    this.targetPos.addScaledVector(this.sideVec, pointerX * 0.55)
    this.targetPos.y += pointerY * 0.32

    if (!this.initialized) {
      this.currentPos.copy(this.targetPos)
      this.currentLook.copy(this.targetLook)
      this.initialized = true
    } else {
      const damp = 1 - Math.exp(-dt * 5.2)
      this.currentPos.lerp(this.targetPos, damp)
      this.currentLook.lerp(this.targetLook, damp)
    }

    camera.position.copy(this.currentPos)
    camera.lookAt(this.currentLook)

    const w = window.innerWidth
    const h = window.innerHeight
    const targetFov = isPortrait ? fov + 9 : fov
    if (Math.abs(camera.fov - targetFov) > 0.02) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-dt * 5))
    }

    if (isPortrait) {
      camera.setViewOffset(w, h, 0, h * 0.14, w, h)
    } else {
      camera.setViewOffset(w, h, -w * offsetX, 0, w, h)
    }
    camera.updateProjectionMatrix()
  }
}
