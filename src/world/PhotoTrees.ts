import * as THREE from 'three'
import { withAir } from './Hour'
import { gltfLoader, photoTexture } from './PhotoAssets'

export type TreeKind =
  | 'PohonA'
  | 'PohonB'
  | 'PohonC'
  | 'PohonSedang'
  | 'PohonJauh'
  | 'Cemara'
  | 'Flamboyan'
  | 'Palem'
  | 'Semak'

interface TreePart {
  geometry: THREE.BufferGeometry
  material: THREE.Material
  leaf: boolean
}

/** x, y, z, rotation around Y, scale, share of the open light that reaches it (1 when left out) */
export type TreePlacement = readonly [number, number, number, number, number, number?]

const wind = { value: 0 }
export const setWindTime = (t: number) => {
  wind.value = t
}

const LEAF_TEXTURE: Record<string, string> = {
  Daun_hijau: '/textures/pbr/daun_hijau.webp',
  Daun_flamboyan: '/textures/pbr/daun_flam.webp',
  Daun_palem: '/textures/pbr/daun_palem.webp',
}

function leafMaterial(name: string): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({
    name,
    map: photoTexture(LEAF_TEXTURE[name], true, false, 4),
    side: THREE.DoubleSide,
    vertexColors: true,
    alphaTest: 0.42,
    alphaToCoverage: true,
  })
  const palm = name === 'Daun_palem'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = wind
    shader.vertexShader = `uniform float uWind;\n${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        float phase = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23;
      #else
        float phase = 0.0;
      #endif
      float sway = ${palm ? '0.018' : '0.010'} * position.y;
      transformed.x += sin(uWind * 1.15 + phase + position.z * 0.55) * sway;
      transformed.z += cos(uWind * 0.92 + phase + position.x * 0.60) * sway * 0.8;`,
    )
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 texel = vMapUv * vec2(textureSize(map, 0));
          float mip = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
          diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + mip * 0.28));
        }`,
      )
      .replace(
        '#include <normal_fragment_begin>',
        // Leaf cards carry crown-shaped normals, so both faces must shade the same way.
        THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          {
            float through = max(0.0, dot(-normal, directionalLights[0].direction)) * 0.35 + 0.10;
            reflectedLight.directDiffuse += through * directionalLights[0].color * RECIPROCAL_PI * diffuseColor.rgb * vec3(1.05, 1.1, 0.55);
          }
        #endif`,
      )
  }
  m.customProgramCacheKey = () => `leaf:${palm}`
  return withAir(m)
}

function barkMaterial(name: string): THREE.Material {
  if (name === 'Pelepah') return withAir(new THREE.MeshLambertMaterial({ name, color: new THREE.Color().setRGB(0.12, 0.23, 0.06) }))
  const base = name === 'Kulit_palem' ? 'palm_tree_bark' : 'bark_brown_02'
  return withAir(
    new THREE.MeshLambertMaterial({
      name,
      map: photoTexture(`/textures/pbr/${base}_diff.webp`, true),
      vertexColors: true,
    }),
  )
}

let library: Promise<Map<TreeKind, TreePart[]>> | null = null

export function loadTreeLibrary(): Promise<Map<TreeKind, TreePart[]>> {
  library ??= gltfLoader.loadAsync('/models/pohon-tropis.glb').then((gltf) => {
    const materials = new Map<string, THREE.Material>()
    const parts = new Map<TreeKind, TreePart[]>()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const holder = /_(kayu|daun)/.test(o.name) ? o.name : (o.parent?.name ?? '')
      const match = /^(\w+?)_(kayu|daun)/.exec(holder)
      if (!match) return
      const matName = (o.material as THREE.Material).name
      const leaf = matName in LEAF_TEXTURE
      let material = materials.get(matName)
      if (!material) {
        material = leaf ? leafMaterial(matName) : barkMaterial(matName)
        materials.set(matName, material)
      }
      const geometry = o.geometry as THREE.BufferGeometry
      geometry.applyMatrix4(o.matrixWorld)
      const kind = match[1] as TreeKind
      parts.set(kind, [...(parts.get(kind) ?? []), { geometry, material, leaf }])
    })
    return parts
  })
  return library
}

const UP = new THREE.Vector3(0, 1, 0)

/** The leaf photos were shot under different light; these bring the species to one exposure */
const LEAF_TONE: Partial<Record<TreeKind, readonly [number, number, number]>> = {
  Palem: [0.42, 0.5, 0.46],
  Flamboyan: [0.8, 0.74, 0.74],
}

/** Instanced trees, split in square cells so the ones outside the view are culled. */
export async function plantTrees(
  layout: Partial<Record<TreeKind, readonly TreePlacement[]>>,
  opts: { cell?: number; seed?: number; barkFar?: number; focus?: THREE.Vector3; shadows?: boolean } = {},
): Promise<THREE.Group> {
  const lib = await loadTreeLibrary()
  const { cell = 70, barkFar = Infinity, focus = new THREE.Vector3() } = opts
  const group = new THREE.Group()
  group.name = 'pohon'
  let seed = opts.seed ?? 7
  const rand = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  const tint = new THREE.Color()

  for (const kind of Object.keys(layout) as TreeKind[]) {
    const parts = lib.get(kind)
    const list = layout[kind]
    if (!parts || !list?.length) continue
    const tone = LEAF_TONE[kind] ?? [1, 1, 1]
    const cells = new Map<string, TreePlacement[]>()
    for (const p of list) {
      const key = `${Math.floor(p[0] / cell)},${Math.floor(p[2] / cell)}`
      cells.set(key, [...(cells.get(key) ?? []), p])
    }
    for (const items of cells.values()) {
      const tints = items.map((p) => {
        const v = (0.82 + rand() * 0.34) * (p[5] ?? 1)
        const warm = rand() * 0.16
        return [v * (0.94 + warm) * tone[0], v * tone[1], v * (0.98 - warm * 0.8) * tone[2]] as const
      })
      for (const part of parts) {
        const use = part.leaf
          ? items.map((p, i) => [p, i] as const)
          : items.map((p, i) => [p, i] as const).filter(([p]) => Math.hypot(p[0] - focus.x, p[2] - focus.z) < barkFar)
        if (!use.length) continue
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, use.length)
        use.forEach(([p, i], k) => {
          q.setFromAxisAngle(UP, p[3])
          m.compose(pos.set(p[0], p[1], p[2]), q, scl.setScalar(p[4]))
          mesh.setMatrixAt(k, m)
          if (part.leaf) mesh.setColorAt(k, tint.setRGB(...tints[i]))
        })
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
        mesh.castShadow = opts.shadows ?? false
        mesh.receiveShadow = (opts.shadows ?? false) && !part.leaf
        mesh.name = `${kind}${part.leaf ? ':daun' : ':kayu'}`
        group.add(mesh)
      }
    }
  }
  return group
}

/** Single tree as a group; fills itself once the shared library has loaded. */
export function treeGroup(kind: TreeKind, scale = 1): THREE.Group {
  const g = new THREE.Group()
  g.name = `pohon:${kind}`
  g.scale.setScalar(scale)
  void loadTreeLibrary().then((lib) => {
    for (const part of lib.get(kind) ?? []) {
      const mesh = new THREE.Mesh(part.geometry, part.material)
      mesh.castShadow = true
      mesh.receiveShadow = !part.leaf
      g.add(mesh)
    }
  })
  return g
}
