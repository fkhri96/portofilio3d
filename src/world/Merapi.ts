import * as THREE from 'three'
import { applyPhotoGround } from './PhotoAssets'
import { getMaterials } from '../engine/materials'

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

function ridge(x: number, y: number): number {
  const a = 1 - Math.abs(vnoise(x, y) * 2 - 1)
  const b = 1 - Math.abs(vnoise(x * 2.15 + 4.3, y * 2.15 - 1.9) * 2 - 1)
  return a * a * 0.65 + b * b * 0.35
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export interface GunungMerapiOptions {
  cx: number
  cy?: number
  cz: number
  height: number
  radius: number
  isMobile: boolean
  /** Disable scene fog on the mountain mesh so it stays crisp from far away */
  ignoreFog?: boolean
  /** Carve a clean flat notch at the front skirt (`z ≈ frontCutZ`) for a cave tunnel portal */
  cavePortalCutout?: {
    worldCenterX: number
    worldFrontZ: number
    halfWidth: number
  }
}

export interface GunungMerapiRig {
  group: THREE.Group
  update: (time: number, cameraPos: THREE.Vector3, skyTint?: THREE.Color) => void
}

/**
 * High-fidelity sculptural 3D Gunung Merapi modeled directly from Selo / Lencoh (Gunung Nganten), Boyolali photos:
 * - Asymmetric silhouette: jagged emerald-forested Pasar Bubrah left shoulder (-X), saddle dip,
 *   towering pale silver-grey bare volcanic ash summit cone with crater notch slightly right (+X),
 *   and a long sweeping concave right ash/scree flank.
 * - Deep radial lahar gullies (jurang), dark forested ravines, sunlit lime ridges, and terraced green Selo foothills.
 * - Dramatic animated billowing white volcanic solfatara plume streaming diagonally up-right from the crater!
 */
export function buildGunungMerapi3D(opts: GunungMerapiOptions): GunungMerapiRig {
  const { cx, cy = -3, cz, height, radius, isMobile, ignoreFog = false, cavePortalCutout } = opts
  const group = new THREE.Group()
  group.name = 'GunungMerapiBoyolali'
  group.position.set(cx, cy, cz)

  const segs = isMobile ? 68 : 118
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, segs, segs)
  geo.rotateX(-Math.PI / 2)

  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)

  // Vivid photographic Merapi palette sampled directly from the 3 Boyolali reference photos
  const cTerraceDeep = new THREE.Color('#2d612b')
  const cTerraceBright = new THREE.Color('#64a33e')
  const cSunlitRidge = new THREE.Color('#b4cf52')
  const cDarkRavine = new THREE.Color('#1d4224')
  const cAshDark = new THREE.Color('#6c6d75')
  const cAshSilver = new THREE.Color('#adb2bd')
  const cAshPale = new THREE.Color('#d8dce6')
  const cCliffBasalt = new THREE.Color('#393d46')
  const tmp = new THREE.Color()

  const mainX = radius * 0.08
  const mainZ = 0
  const shoulderX = -radius * 0.25
  const shoulderZ = radius * 0.08

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const rOuter = Math.hypot(x, z) / radius
    if (rOuter >= 1.0) {
      pos.setY(i, -6)
      colors[i * 3] = cTerraceDeep.r
      colors[i * 3 + 1] = cTerraceDeep.g
      colors[i * 3 + 2] = cTerraceDeep.b
      continue
    }

    // 1. Primary Merapi Stratovolcano Ash Cone (asymmetric sweeping right apron)
    const dxM = x - mainX
    const dzM = z - mainZ
    const rM = Math.hypot(dxM * (dxM > 0 ? 0.86 : 1.06), dzM) / (radius * 0.88)
    const mainCone = rM < 1 ? Math.pow(1 - rM, 1.72) : 0

    // 2. Jagged Emerald Pasar Bubrah Left Shoulder (Photos 1, 2, 3)
    const dxS = x - shoulderX
    const dzS = z - shoulderZ
    const rS = Math.hypot(dxS * 0.8, dzS * 1.08) / (radius * 0.68)
    const shoulderProfile = rS < 1 ? Math.pow(1 - rS, 1.48) * 0.7 : 0
    const jaggedCrest = ridge(x * 0.044 + 2.1, z * 0.044 - 1.3) * 0.16 * shoulderProfile

    let hNorm = Math.max(mainCone, shoulderProfile + jaggedCrest) + Math.min(mainCone, shoulderProfile) * 0.16

    // 3. Radial Erosion Gullies & Lahar Chutes (jurang Merapi)
    const ang = Math.atan2(dzM, dxM)
    const gullyWave = Math.sin(ang * 11 + fbm(x * 0.032, z * 0.032, 2) * 3.1) * 0.5 + 0.5
    const gullyDepth =
      gullyWave *
      0.135 *
      smoothstep(0.06, 0.35, rM) *
      (1 - smoothstep(0.74, 0.98, rOuter))
    const crags = (ridge(x * 0.058, z * 0.058) - 0.35) * 0.09 * hNorm

    hNorm = hNorm - gullyDepth * hNorm + crags

    // 4. Summit Crater Rim Notch
    if (rM < 0.088) {
      const notch = 1 - smoothstep(0.0, 0.088, rM)
      hNorm -= notch * 0.072
    }

    const skirtFade = 1 - smoothstep(0.8, 0.99, rOuter)
    let y = Math.max(-5, hNorm * height * skirtFade)

    // Optional Cave Portal Cutout in front cliff face (so the approach road enters smoothly without clipping!)
    let portalWallFactor = 0
    if (cavePortalCutout) {
      const wx = cx + x
      const wz = cz + z
      const dxP = Math.abs(wx - cavePortalCutout.worldCenterX)
      if (wz > cavePortalCutout.worldFrontZ - 6) {
        // Carve a crisp corridor in front of the cave mouth
        const zBlend = smoothstep(cavePortalCutout.worldFrontZ - 6, cavePortalCutout.worldFrontZ + 1.5, wz)
        const xCorridor = 1 - smoothstep(cavePortalCutout.halfWidth * 0.85, cavePortalCutout.halfWidth * 2.5, dxP)
        y = THREE.MathUtils.lerp(y, -cy - 0.35, zBlend * xCorridor)
        portalWallFactor =
          smoothstep(cavePortalCutout.worldFrontZ - 14, cavePortalCutout.worldFrontZ, wz) *
          (1 - smoothstep(cavePortalCutout.halfWidth * 0.7, cavePortalCutout.halfWidth * 3.8, dxP))
      }
    }

    pos.setY(i, y)

    // 5. Realistic Photographic Vertex Coloring
    const elev = Math.max(0, y / height)
    const nFine = fbm(x * 0.09, z * 0.09, 3)
    const terraceLine = Math.sin(y * 1.4 + nFine * 2.4) * 0.5 + 0.5

    tmp.copy(cTerraceDeep).lerp(cTerraceBright, terraceLine * 0.62 + nFine * 0.38)
    tmp.lerp(cDarkRavine, smoothstep(0.54, 0.92, gullyWave) * 0.52)

    // Sunlit warm lime-emerald Pasar Bubrah ridge highlights (Photos 1 & 3)
    const isLeftFront = smoothstep(radius * 0.14, -radius * 0.25, x)
    tmp.lerp(cSunlitRidge, isLeftFront * smoothstep(0.22, 0.58, elev) * (1 - gullyWave) * 0.65)

    // Bare pale-silver volcanic ash summit & sweeping right scree slope (Photos 1 & 2)
    const ashThreshold = 0.54 - smoothstep(-radius * 0.12, radius * 0.42, x) * 0.26 + (nFine - 0.5) * 0.08
    const ashFactor = smoothstep(ashThreshold, ashThreshold + 0.17, elev)
    if (ashFactor > 0.01) {
      const ashTone = cAshDark
        .clone()
        .lerp(cAshSilver, smoothstep(0.3, 0.82, 1 - gullyWave * 0.6 + nFine * 0.35))
        .lerp(cAshPale, smoothstep(0.64, 0.95, elev) * (0.45 + nFine * 0.55))
      tmp.lerp(ashTone, ashFactor)
    }

    if (portalWallFactor > 0.01) {
      tmp.lerp(cCliffBasalt, portalWallFactor * 0.82)
    }

    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()

  const mats = getMaterials()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    fog: !ignoreFog,
  })

  applyPhotoGround(mat, { flat: 'aerial_grass_rock', steep: 'cliff_side', flatSize: 26, steepSize: 34, relief: 1.1, natural: 0.22, haze: 0.0017 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  group.add(mesh)

  // Dramatic Billowing White Volcanic Solfatara Plume drifting diagonally up-right from Merapi crater (Photo 1!)
  const plumeCount = isMobile ? 9 : 15
  const plumeMeshes: { mesh: THREE.Mesh; offset: number }[] = []
  const scaleFactor = height / 96

  for (let i = 0; i < plumeCount; i++) {
    const pMat = new THREE.MeshBasicMaterial({
      map: mats.mistPuff,
      color: new THREE.Color('#ffffff'),
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      fog: false,
    })
    const baseScale = (16 + (i / plumeCount) * 34) * scaleFactor
    const pMesh = new THREE.Mesh(new THREE.PlaneGeometry(baseScale * 1.28, baseScale * 0.95), pMat)
    pMesh.position.set(mainX + 4 * scaleFactor, height * 0.9, mainZ)
    plumeMeshes.push({ mesh: pMesh, offset: i / plumeCount })
    group.add(pMesh)
  }

  const white = new THREE.Color('#ffffff')
  return {
    group,
    update(time: number, cameraPos: THREE.Vector3, skyTint?: THREE.Color) {
      for (let i = 0; i < plumeMeshes.length; i++) {
        const item = plumeMeshes[i]
        const cyc = (time * 0.055 + item.offset) % 1
        item.mesh.position.set(
          mainX + (2 + cyc * 66 + Math.sin(time * 0.45 + i) * 2.2) * scaleFactor,
          height * 0.89 + (Math.pow(cyc, 0.85) * 34 + Math.cos(time * 0.35 + i) * 1.4) * scaleFactor,
          mainZ - cyc * 14 * scaleFactor,
        )
        item.mesh.lookAt(cameraPos)
        const growth = 0.45 + Math.sin(cyc * Math.PI) * 1.18
        item.mesh.scale.setScalar(growth)
        const m = item.mesh.material as THREE.MeshBasicMaterial
        m.opacity = Math.sin(cyc * Math.PI) * 0.78
        if (skyTint) {
          m.color.copy(skyTint).lerp(white, 0.78)
        }
      }
    },
  }
}

/** Broad emerald highland companion massif Gunung Merbabu */
export function buildGunungMerbabu3D(
  cx: number,
  cz: number,
  height: number,
  radius: number,
  isMobile: boolean,
  ignoreFog = false,
): THREE.Group {
  const g = new THREE.Group()
  g.name = 'GunungMerbabuBoyolali'
  g.position.set(cx, -3, cz)

  const segs = isMobile ? 46 : 76
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2, segs, segs)
  geo.rotateX(-Math.PI / 2)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)
  const cForest = new THREE.Color('#2c5834')
  const cSavanna = new THREE.Color('#738f4d')
  const cPeak = new THREE.Color('#8e928d')
  const tmp = new THREE.Color()

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const z = pos.getZ(i)
    const r = Math.hypot(x * 0.9, z) / radius
    if (r >= 1) {
      pos.setY(i, -6)
      colors[i * 3] = cForest.r
      colors[i * 3 + 1] = cForest.g
      colors[i * 3 + 2] = cForest.b
      continue
    }
    const profile = Math.pow(1 - r, 1.68)
    const ridges = (ridge(x * 0.04, z * 0.04) - 0.3) * 0.14 * profile
    const y = Math.max(-5, (profile + ridges) * height)
    pos.setY(i, y)

    const elev = Math.max(0, y / height)
    tmp.copy(cForest)
    if (elev > 0.35) tmp.lerp(cSavanna, smoothstep(0.35, 0.72, elev))
    if (elev > 0.78) tmp.lerp(cPeak, smoothstep(0.78, 0.96, elev))
    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    fog: !ignoreFog,
  })
  applyPhotoGround(mat, { flat: 'aerial_grass_rock', steep: 'cliff_side', flatSize: 26, steepSize: 34, relief: 1.1, natural: 0.22, haze: 0.0017 })
  const mesh = new THREE.Mesh(geo, mat)
  mesh.receiveShadow = true
  g.add(mesh)
  return g
}
