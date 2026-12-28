import * as THREE from 'three'
import { withAir } from './Hour'
import { gltfLoader, photoTexture } from './PhotoAssets'
import type { TreePlacement } from './PhotoTrees'

/** Scanned mossy rocks (unit radius, origin at the base) and ferns, both Poly Haven CC0. */
interface NatureLibrary {
  rocks: THREE.BufferGeometry[]
  ferns: THREE.BufferGeometry[]
}

let library: Promise<NatureLibrary> | null = null

export function loadNatureLibrary(): Promise<NatureLibrary> {
  library ??= gltfLoader.loadAsync('/models/batu-pakis.glb').then((gltf) => {
    const rocks: THREE.BufferGeometry[] = []
    const ferns: THREE.BufferGeometry[] = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const geometry = o.geometry as THREE.BufferGeometry
      geometry.applyMatrix4(o.matrixWorld)
      ;(o.name.startsWith('Batu') ? rocks : ferns).push(geometry)
    })
    return { rocks, ferns }
  })
  return library
}

let rockMat: THREE.MeshStandardMaterial | null = null
let fernMat: THREE.MeshStandardMaterial | null = null

function scannedRockMaterial(): THREE.MeshStandardMaterial {
  rockMat ??= new THREE.MeshStandardMaterial({
    name: 'Batu_lumut',
    map: photoTexture('/textures/pbr/batu_lumut_diff.webp', true),
    normalMap: photoTexture('/textures/pbr/batu_lumut_nor.webp', false),
    roughness: 0.92,
    metalness: 0,
  })
  return rockMat
}

function fernMaterial(): THREE.MeshStandardMaterial {
  fernMat ??= withAir(
    new THREE.MeshStandardMaterial({
      name: 'Pakis',
      map: photoTexture('/textures/pbr/pakis.webp', true, false, 4),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.8,
      metalness: 0,
    }),
  )
  return fernMat
}

/** Scanned rock of the given radius; `material` replaces the scan for stretched cliff masses. */
export function scannedRock(radius: number, seed: number, material?: THREE.Material): THREE.Group {
  const g = new THREE.Group()
  g.name = 'batu'
  void loadNatureLibrary().then(({ rocks }) => {
    const mesh = new THREE.Mesh(rocks[Math.abs(Math.floor(seed)) % rocks.length], material ?? scannedRockMaterial())
    mesh.scale.setScalar(radius * 1.25)
    mesh.position.y = -radius * 0.6
    mesh.rotation.y = seed * 1.7
    mesh.castShadow = true
    mesh.receiveShadow = true
    g.add(mesh)
  })
  return g
}

/** Clump of scanned ferns, about one metre across at scale 1. */
export function fernClump(scale: number, seed: number): THREE.Group {
  const g = new THREE.Group()
  g.name = 'pakis'
  g.scale.setScalar(scale)
  void loadNatureLibrary().then(({ ferns }) => {
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(ferns[(seed + i) % ferns.length], fernMaterial())
      const a = seed * 1.3 + i * 2.1
      mesh.position.set(Math.cos(a) * 0.28 * i, 0, Math.sin(a) * 0.28 * i)
      mesh.rotation.y = a * 1.9
      mesh.scale.setScalar(1.35 - i * 0.2)
      mesh.castShadow = true
      mesh.receiveShadow = true
      g.add(mesh)
    }
  })
  return g
}

/** Many single ferns at once, one draw call per scanned plant */
export async function plantFerns(list: readonly TreePlacement[], size = 1): Promise<THREE.Group> {
  const { ferns } = await loadNatureLibrary()
  const light = [...ferns].sort((a, b) => (a.index?.count ?? 0) - (b.index?.count ?? 0)).slice(0, 2)
  const group = new THREE.Group()
  group.name = 'pakis'
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  const tint = new THREE.Color()
  light.forEach((geometry, k) => {
    const mine = list.filter((_, i) => i % light.length === k)
    const mesh = new THREE.InstancedMesh(geometry, fernMaterial(), mine.length)
    mine.forEach((p, i) => {
      m.compose(pos.set(p[0], p[1], p[2]), q.setFromAxisAngle(up, p[3]), scl.setScalar(p[4] * size))
      mesh.setMatrixAt(i, m)
      const v = (0.8 + ((i * 0.618) % 1) * 0.35) * (p[5] ?? 1)
      mesh.setColorAt(i, tint.setRGB(v, v, v * 0.92))
    })
    mesh.computeBoundingSphere()
    group.add(mesh)
  })
  return group
}
