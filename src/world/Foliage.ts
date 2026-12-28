import * as THREE from 'three'
import { BOYOLALI_SITES, terrainHeight } from './Terrain'
import { fernClump, scannedRock } from './PhotoNature'
import { plantTrees, treeGroup, type TreeKind, type TreePlacement } from './PhotoTrees'

/** Library trees stand 9 to 10 m tall; the islands are built at a bit over half that scale. */
const TREE_UNIT = 0.6

function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Tree with photographed leaves and bark, modelled in Blender. */
export function createRealisticTree(
  scale = 1,
  variant: 'broad' | 'pine' = 'broad',
  hueShift = 0,
): THREE.Group {
  const kind: TreeKind = variant === 'pine' ? 'Cemara' : 'PohonSedang'
  const g = treeGroup(kind, scale * TREE_UNIT)
  g.rotation.y = hueShift * 9
  return g
}

let fernSeed = 0

/** Fern bush for waterfall banks, stone walls and jungle paths */
export function createTropicalFern(scale = 1): THREE.Group {
  return fernClump(scale, fernSeed++)
}

/** Weathered mossy river boulder from a photogrammetry scan */
export function createMossyBoulder(radius = 1, seed = 1, material?: THREE.Material): THREE.Group {
  return scannedRock(radius, seed, material)
}

/** Classic Javanese ornamental black-iron streetlight with warm glass globe */
export function createStreetLamp(height = 4.2, withPointLight = false): THREE.Group {
  const g = new THREE.Group()
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#1f242c',
    roughness: 0.42,
    metalness: 0.72,
  })
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.65, 10), ironMat)
  base.position.y = 0.32
  base.castShadow = true
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.085, height, 10), ironMat)
  pole.position.y = height / 2
  pole.castShadow = true
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 8, 14), ironMat)
  collar.rotation.x = Math.PI / 2
  collar.position.y = height - 0.15

  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 14, 12),
    new THREE.MeshStandardMaterial({
      color: '#fff3d1',
      emissive: '#ffb85c',
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  )
  globe.position.y = height + 0.14

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.18, 10), ironMat)
  cap.position.y = height + 0.34

  g.add(base, pole, collar, globe, cap)

  if (withPointLight) {
    const pt = new THREE.PointLight('#ffbe6b', 4.5, 15, 1.7)
    pt.position.y = height + 0.1
    g.add(pt)
  }
  return g
}

/** Scatters natural groves of trees from the Blender library across the hills */
export function createBoyolaliGroves(isMobile: boolean): THREE.Group {
  const group = new THREE.Group()
  const rand = seeded(7711)

  const avoidPads = [
    { x: BOYOLALI_SITES.selo.x, z: BOYOLALI_SITES.selo.z, r: 9.5 },
    { x: BOYOLALI_SITES.gapuraBoyolali.x, z: BOYOLALI_SITES.gapuraBoyolali.z, r: 18.5 },
    { x: BOYOLALI_SITES.simpangLima.x, z: BOYOLALI_SITES.simpangLima.z, r: 29.5 },
    { x: BOYOLALI_SITES.kelok9.x, z: BOYOLALI_SITES.kelok9.z, r: 28.0 },
    { x: BOYOLALI_SITES.cengklikWater.x, z: BOYOLALI_SITES.cengklikWater.z, r: 27.5 },
    { x: BOYOLALI_SITES.cengklikShore.x, z: BOYOLALI_SITES.cengklikShore.z, r: 13.5 },
    { x: BOYOLALI_SITES.kampus.x, z: BOYOLALI_SITES.kampus.z, r: 18.0 },
    { x: BOYOLALI_SITES.pendopo.x, z: BOYOLALI_SITES.pendopo.z, r: 12.5 },
  ]

  const layout: Partial<Record<TreeKind, TreePlacement[]>> = {}
  const put = (kind: TreeKind, x: number, y: number, z: number, scale: number) =>
    (layout[kind] ??= []).push([x, y, z, rand() * Math.PI * 2, scale])

  const count = isMobile ? 90 : 230
  let placed = 0
  let tries = 0

  while (placed < count && tries < count * 8) {
    tries++
    const x = (rand() - 0.5) * 175
    const z = 14 - rand() * 355
    if (z <= -144 && z >= -204 && Math.abs(x) < 16) continue
    if (avoidPads.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) continue

    const y = terrainHeight(x, z)
    if (y < 0.35) continue

    const pine = z > -35 || z < -195 || rand() > 0.55
    const roll = rand()
    const kind: TreeKind = pine ? 'Cemara' : roll > 0.9 ? 'Palem' : roll > 0.82 ? 'Flamboyan' : 'PohonSedang'
    const scale = TREE_UNIT * (0.85 + rand() * 0.95)
    put(kind, x, y - 0.12, z, scale)
    if (!isMobile || placed % 2 === 0) {
      const a = rand() * Math.PI * 2
      const r = 1.2 + rand() * 2.6
      const sx = x + Math.cos(a) * r
      const sz = z + Math.sin(a) * r
      put('Semak', sx, terrainHeight(sx, sz) - 0.05, sz, 0.7 + rand() * 0.8)
    }
    placed++
  }

  void plantTrees(layout, { cell: 60, seed: 77, shadows: true }).then((trees) => group.add(trees))
  return group
}
