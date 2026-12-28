import * as THREE from 'three'
import { applyPhotoGround } from './PhotoAssets'
import { getMaterials } from '../engine/materials'
import { ValleyMist, type MistPuffSpec } from '../fx/Mist'
import { buildGunungMerapi3D, buildGunungMerbabu3D, type GunungMerapiRig } from './Merapi'

/** Ordered Boyolali (Jawa Tengah) -> Sumatera Barat (Padang) landmark coordinates along continuous terrain */
export const BOYOLALI_SITES = {
  selo: new THREE.Vector3(0, 6.0, 0),
  gapuraBoyolali: new THREE.Vector3(14, 2.2, -32),
  simpangLima: new THREE.Vector3(-16, 1.6, -86),
  cepogo: new THREE.Vector3(14, 2.2, -32),
  kelok9: new THREE.Vector3(14, 1.8, -152),
  cengklikWater: new THREE.Vector3(-16, 0.0, -218),
  cengklikShore: new THREE.Vector3(-6, 0.85, -214),
  corridorStart: new THREE.Vector3(8, 2.2, -112),
  corridorEnd: new THREE.Vector3(-8, 2.4, -128),
  kampus: new THREE.Vector3(12, 4.2, -280),
  pendopo: new THREE.Vector3(-10, 5.4, -330),
} as const

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return n - Math.floor(n)
}

function vnoise(x: number, y: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = hash2(ix, iy)
  const b = hash2(ix + 1, iy)
  const c = hash2(ix, iy + 1)
  const d = hash2(ix + 1, iy + 1)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function fbm(x: number, y: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += vnoise(x * freq, y * freq) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.04
  }
  return sum / norm
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

/**
 * Continuous heightfield for Kabupaten Boyolali:
 * Rolling green Selo/Cepogo foothills + carved Waduk Cengklik basin +
 * flattened pads for each landmark + framing highland ridges.
 */
export function terrainHeight(x: number, z: number): number {
  const macro = (fbm(x * 0.014 + 3.1, z * 0.014 - 1.7, 4) - 0.45) * 9.5
  const micro = (fbm(x * 0.055, z * 0.055, 3) - 0.5) * 1.4
  const sideDist = Math.abs(x)
  const sideHills = smoothstep(36, 128, sideDist) * (16 + fbm(x * 0.025, z * 0.025, 3) * 18)

  let h = 1.8 + macro + micro + sideHills

  const pads: { cx: number; cz: number; y: number; rIn: number; rOut: number }[] = [
    { cx: BOYOLALI_SITES.selo.x, cz: BOYOLALI_SITES.selo.z, y: BOYOLALI_SITES.selo.y, rIn: 6.5, rOut: 19 },
    {
      cx: BOYOLALI_SITES.gapuraBoyolali.x,
      cz: BOYOLALI_SITES.gapuraBoyolali.z,
      y: BOYOLALI_SITES.gapuraBoyolali.y,
      rIn: 14.5,
      rOut: 25,
    },
    {
      cx: BOYOLALI_SITES.simpangLima.x,
      cz: BOYOLALI_SITES.simpangLima.z,
      y: BOYOLALI_SITES.simpangLima.y,
      rIn: 24.0,
      rOut: 37,
    },
    {
      cx: BOYOLALI_SITES.kelok9.x,
      cz: BOYOLALI_SITES.kelok9.z,
      y: BOYOLALI_SITES.kelok9.y,
      rIn: 18.0,
      rOut: 30,
    },
    {
      cx: BOYOLALI_SITES.cengklikShore.x,
      cz: BOYOLALI_SITES.cengklikShore.z,
      y: BOYOLALI_SITES.cengklikShore.y,
      rIn: 6.5,
      rOut: 15,
    },
    { cx: BOYOLALI_SITES.kampus.x, cz: BOYOLALI_SITES.kampus.z, y: BOYOLALI_SITES.kampus.y, rIn: 13.5, rOut: 26 },
    { cx: BOYOLALI_SITES.pendopo.x, cz: BOYOLALI_SITES.pendopo.z, y: BOYOLALI_SITES.pendopo.y, rIn: 8.5, rOut: 21 },
  ]

  for (const pad of pads) {
    const d = Math.hypot(x - pad.cx, z - pad.cz)
    if (d < pad.rOut) {
      const w = 1 - smoothstep(pad.rIn, pad.rOut, d)
      h = h * (1 - w) + pad.y * w
    }
  }

  if (z <= -146 && z >= -202) {
    const t = Math.max(0, Math.min(1, (-z - 152) / (194 - 152)))
    const cx = THREE.MathUtils.lerp(BOYOLALI_SITES.corridorStart.x, BOYOLALI_SITES.corridorEnd.x, t)
    const cy = THREE.MathUtils.lerp(BOYOLALI_SITES.corridorStart.y, BOYOLALI_SITES.corridorEnd.y, t)
    const d = Math.abs(x - cx)
    if (d < 16) {
      const w = (1 - smoothstep(5.5, 16, d)) * smoothstep(-146, -153, z) * smoothstep(-202, -193, z)
      h = h * (1 - w) + cy * w
    }
  }

  const dxW = (x - BOYOLALI_SITES.cengklikWater.x) / 24
  const dzW = (z - BOYOLALI_SITES.cengklikWater.z) / 20
  const dW = Math.hypot(dxW, dzW)
  if (dW < 1.35) {
    const basin = 1 - smoothstep(0.55, 1.35, dW)
    const shoreDist = Math.hypot(x - BOYOLALI_SITES.cengklikShore.x, z - BOYOLALI_SITES.cengklikShore.z)
    const shoreKeep = 1 - smoothstep(5.5, 11.5, shoreDist)
    const targetDepth = -2.3
    h = h * (1 - basin * (1 - shoreKeep * 0.85)) + targetDepth * basin * (1 - shoreKeep * 0.85)
  }

  return h
}

export class BoyolaliTerrain {
  readonly group = new THREE.Group()
  readonly mist: ValleyMist
  private readonly merapi: GunungMerapiRig

  constructor(isMobile: boolean) {
    const mats = getMaterials()

    // 1. Continuous High-Resolution Highland Terrain Mesh covering Boyolali -> Sumatera Barat stops
    const width = 320
    const length = 430
    const segX = isMobile ? 105 : 176
    const segZ = isMobile ? 135 : 230
    const geo = new THREE.PlaneGeometry(width, length, segX, segZ)
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, 0, -172)

    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    const colDeepGreen = new THREE.Color('#2f592c')
    const colTerraceGreen = new THREE.Color('#5a8f3e')
    const colSunlitLime = new THREE.Color('#80ab4b')
    const colSoil = new THREE.Color('#665544')
    const colRock = new THREE.Color('#565350')
    const colShore = new THREE.Color('#443c32')
    const tmpCol = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setY(i, terrainHeight(x, z))
    }
    geo.computeVertexNormals()
    const norm = geo.attributes.normal

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const ny = norm.getY(i)
      const patch = fbm(x * 0.055, z * 0.055, 3)

      // Subtle emerald vegetable-terrace striping in the Selo / Lencoh foothills (Photo 1!)
      const terraceBand = Math.sin(y * 2.2 + fbm(x * 0.08, z * 0.08, 2) * 3.0) * 0.5 + 0.5
      tmpCol.copy(colDeepGreen).lerp(colTerraceGreen, patch * 0.65 + terraceBand * 0.35)
      if (y > 4.5 && patch > 0.58) {
        tmpCol.lerp(colSunlitLime, smoothstep(0.58, 0.82, patch) * 0.55)
      }

      const slope = 1 - ny
      if (slope > 0.13) tmpCol.lerp(colSoil, smoothstep(0.13, 0.3, slope))
      if (slope > 0.28) tmpCol.lerp(colRock, smoothstep(0.28, 0.52, slope))
      if (y < 0.45) tmpCol.lerp(colShore, smoothstep(0.45, -0.35, y))

      colors[i * 3] = tmpCol.r
      colors[i * 3 + 1] = tmpCol.g
      colors[i * 3 + 2] = tmpCol.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const terrainMat = applyPhotoGround(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }),
      { flat: 'leafy_grass', steep: 'rock_face_03', flatSize: 3.4, steepSize: 9, relief: 0.8, natural: 0.3, haze: 0.0013 },
    )

    const terrainMesh = new THREE.Mesh(geo, terrainMat)
    terrainMesh.receiveShadow = true
    this.group.add(terrainMesh)

    // 2. Monumental Vivid Gunung Merapi (ignoreFog: true so it NEVER gets washed out by distance fog!)
    this.merapi = buildGunungMerapi3D({
      cx: 10,
      cy: -3,
      cz: -448,
      height: 124,
      radius: 136,
      isMobile,
      ignoreFog: true,
    })
    this.group.add(this.merapi.group)

    // Companion Gunung Merbabu / Marapi broad emerald highland massif to the right-rear
    this.group.add(buildGunungMerbabu3D(128, -462, 86, 122, isMobile, true))

    // 3. Soft Drifting Valley Mist tucked into side troughs (never blocking Gunung Merapi!)
    const puffs: MistPuffSpec[] = []
    const puffCount = isMobile ? 16 : 28
    for (let i = 0; i < puffCount; i++) {
      const t = i / puffCount
      const z = -22 - t * 225
      const sideSign = i % 2 === 0 ? -1 : 1
      const side = sideSign * (44 + (i % 4) * 14)
      const baseH = 4.2 + (i % 3) * 2.2
      puffs.push({
        x: side,
        y: baseH,
        z,
        w: 36 + (i % 3) * 10,
        h: 9 + (i % 3) * 3.5,
        alpha: 0.16,
      })
    }
    this.mist = new ValleyMist(mats.mistPuff, puffs)
    this.group.add(this.mist.mesh)
  }

  update(time: number, horizonColor: THREE.Color, mistStrength: number, cameraPos: THREE.Vector3) {
    this.mist.update(time, horizonColor, mistStrength)
    this.merapi.update(time, cameraPos, horizonColor)
  }
}
