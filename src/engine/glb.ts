import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const loader = new GLTFLoader()

export interface GlbSlotOptions {
  /** Path under /models/, e.g. '/models/gramofon.glb' */
  url: string
  /** Target bounding height (or max dimension) to normalize imported Blender/Roblox models */
  targetSize: number
  /** Procedural fallback group that stays visible unless a custom GLB is placed in public/models/ */
  fallback: THREE.Object3D
  /** Optional parent group where the loaded GLB will be mounted */
  parent: THREE.Object3D
  position?: THREE.Vector3
  rotationY?: number
}

/**
 * Hybrid Three.js + GLB loader:
 * Renders the procedural mesh immediately, and if a custom `.glb` exists in `public/models/`,
 * swaps it in cleanly with shadows enabled and normalized grounding (y = 0 at base).
 */
export async function mountHybridGlb(opts: GlbSlotOptions): Promise<THREE.Object3D | null> {
  try {
    const head = await fetch(opts.url, { method: 'HEAD' })
    const contentType = head.headers.get('content-type') || ''
    // Vite dev server returns text/html (index.html fallback) for missing files
    if (!head.ok || contentType.includes('text/html')) {
      return null
    }

    const gltf = await loader.loadAsync(opts.url)
    const root = gltf.scene
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true
        obj.receiveShadow = true
      }
    })

    // Normalize scale & ground the model so its bottom sits cleanly on y = 0
    const box = new THREE.Box3().setFromObject(root)
    const size = new THREE.Vector3()
    const center = new THREE.Vector3()
    box.getSize(size)
    box.getCenter(center)
    const maxDim = Math.max(size.x, size.y, size.z, 0.001)
    const scale = opts.targetSize / maxDim
    root.scale.setScalar(scale)
    root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale)

    const wrapper = new THREE.Group()
    wrapper.name = `glb:${opts.url}`
    wrapper.add(root)
    if (opts.position) wrapper.position.copy(opts.position)
    if (opts.rotationY) wrapper.rotation.y = opts.rotationY

    opts.fallback.visible = false
    opts.parent.add(wrapper)
    return wrapper
  } catch {
    // No custom GLB present — keep procedural diorama seamlessly
    return null
  }
}
