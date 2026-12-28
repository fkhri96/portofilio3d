import * as THREE from 'three'
import { photoTexture } from '../world/PhotoAssets'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { plantTrees, type TreePlacement } from '../world/PhotoTrees'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { getMaterials } from '../engine/materials'
import { layerProgress } from '../film/journey'
import { RealisticWater } from '../fx/Water'
import { createRealisticTree } from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { applyLayerReveal, createCanvasTexture } from './kit'

/** Helper: converts a canvas height buffer into a real tangent-space normal map */
function heightFieldToNormal(heights: Float32Array, size: number, strength: number, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const d = img.data
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const inv = 1 / Math.hypot(dx, dy, 1)
      const i = (y * size + x) * 4
      d[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255)
      d[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255)
      d[i + 2] = Math.round((inv * 0.5 + 0.5) * 255)
      d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeatX, repeatY)
  tex.anisotropy = 4
  return tex
}

/** The model ships as 700+ tiny meshes; one mesh per material keeps the frame cheap. */
function mergeByMaterial(layer: THREE.Object3D) {
  layer.updateWorldMatrix(true, true)
  const inverse = layer.matrixWorld.clone().invert()
  const groups = new Map<THREE.Material, THREE.Mesh[]>()
  layer.traverse((o) => {
    if (o instanceof THREE.Mesh && o.visible) {
      const m = o.material as THREE.Material
      groups.set(m, [...(groups.get(m) ?? []), o])
    }
  })
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) continue
    const parts = meshes.map((mesh) => {
      const flat = (mesh.geometry as THREE.BufferGeometry).index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      for (const name of Object.keys(flat.attributes)) {
        if (!['position', 'normal', 'uv'].includes(name)) flat.deleteAttribute(name)
      }
      return flat.applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)) as THREE.BufferGeometry
    })
    const merged = mergeGeometries(parts)
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = meshes[0].castShadow
    mesh.receiveShadow = meshes[0].receiveShadow
    for (const old of meshes) old.removeFromParent()
    layer.add(mesh)
  }
}

/**
 * Stop 02 — Simpang Siaga / Simpang Lima Boyolali (Monumen Patung Kuda Arjuna Wiwaha · Pagi Cerah)
 * Versi realistis sepi tanpa kendaraan: memuat `/models/simpang-lima-boyolali.glb`
 * dengan tekstur PBR batu tempel Voronoi, batu susun horizontal, trotoar papan catur diagonal
 * bernormal-map, bundaran aspal 5 cabang lengkap dengan marka zig-zag kuning & zebra cross,
 * kolam refleksi Fresnel, patung 13 kuda perunggu + kereta Arjuna, dan gedung-gedung sekitar kota Boyolali.
 */
export class WebIsland {
  readonly group = new THREE.Group()
  readonly moatWater: RealisticWater
  private readonly layers: THREE.Group[] = []

  constructor() {
    this.group.position.copy(BOYOLALI_SITES.simpangLima)
    const mats = getMaterials()

    // Shallow reflecting water moat around the stacked-slate pedestal
    this.moatWater = new RealisticWater({
      width: 12.6,
      depth: 5.5,
      rippleNormal: mats.waterRipple,
      deepColor: new THREE.Color('#132c36'),
      shallowColor: new THREE.Color('#28525c'),
    })
    this.moatWater.mesh.position.set(0.3, 1.56, 0)
    this.group.add(this.moatWater.mesh)

    // Dense mature tropical Banyan/Angsana trees massed behind the right-rear side of Simpang Siaga (Photos 1, 4, 5, 7)
    const treeSpecs: [number, number, number][] = [
      [8.2, -6.2, 1.75],
      [11.2, -3.6, 1.85],
      [11.8, -7.8, 1.6],
      [5.8, -8.4, 1.55],
      [13.4, -0.5, 1.65],
      [12.8, 5.2, 1.4],
      [-12.2, -9.2, 1.35],
      [-15.2, 10.5, 1.25],
    ]
    for (const [tx, tz, sc] of treeSpecs) {
      const tree = createRealisticTree(sc, 'broad', ((tx * 3 + tz) % 5) * 0.1 - 0.2)
      tree.position.set(tx, 0.12, tz)
      this.group.add(tree)
    }

    // Ornamental planting: shrubs along the stone wall and low clumps on the lawn
    const shrubs: TreePlacement[] = []
    const jitter = (n: number) => {
      const v = Math.sin(n * 91.7) * 43758.5453
      return v - Math.floor(v)
    }
    for (let i = 0; i < 30; i++) {
      const ang = (i / 30) * Math.PI * 2 + jitter(i) * 0.12
      if (i % 5 === 4) continue
      shrubs.push([Math.cos(ang) * 9.75, 0.5, Math.sin(ang) * 9.75, jitter(i + 0.5) * 6.28, 0.42 + jitter(i + 0.2) * 0.24])
    }
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2 + jitter(i + 0.8) * 0.2
      const r = 6.4 + jitter(i + 0.9) * 1.5
      const x = Math.cos(ang) * r
      const z = Math.sin(ang) * r
      if (Math.abs(x) < 7.4 && Math.abs(z) < 3.4) continue
      shrubs.push([x, 1.32, z, jitter(i + 0.4) * 6.28, 0.2 + jitter(i + 0.3) * 0.16])
    }
    void plantTrees({ Semak: shrubs }, { cell: 40, seed: 5, shadows: true }).then((g) => this.group.add(g))

    // Warm architectural grazing uplights illuminating the dark basalt cliff & 13 bronze horses
    const uplight1 = new THREE.PointLight('#ffd28c', 7.5, 16, 1.55)
    uplight1.position.set(-1.8, 2.6, 3.6)
    const uplight2 = new THREE.PointLight('#ffdc9f', 6.5, 15, 1.55)
    uplight2.position.set(2.8, 2.6, 3.4)
    const uplightBack = new THREE.PointLight('#ffd28c', 4.5, 13, 1.6)
    uplightBack.position.set(0.5, 2.6, -3.5)
    this.group.add(uplight1, uplight2, uplightBack)

    void this.loadSimpangLimaGlb()
  }

  /** Voronoi polygonal river/andesite stone wall PBR texture + normal map (matching Photo 2!) */
  private createPolygonalStonePbr(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
    const size = 256
    const grid = 6
    const pts: [number, number, number][] = []
    for (let gy = 0; gy < grid; gy++) {
      for (let gx = 0; gx < grid; gx++) {
        const h1 = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453
        const h2 = Math.sin(gx * 269.5 + gy * 183.3) * 43758.5453
        const h3 = Math.sin(gx * 419.2 + gy * 371.9) * 43758.5453
        pts.push([
          (gx + 0.15 + (h1 - Math.floor(h1)) * 0.7) / grid,
          (gy + 0.15 + (h2 - Math.floor(h2)) * 0.7) / grid,
          h3 - Math.floor(h3),
        ])
      }
    }

    const cv = document.createElement('canvas')
    cv.width = size
    cv.height = size
    const ctx = cv.getContext('2d')!
    const img = ctx.createImageData(size, size)
    const d = img.data
    const heights = new Float32Array(size * size)

    for (let y = 0; y < size; y++) {
      const v = y / size
      for (let x = 0; x < size; x++) {
        const u = x / size
        let d1 = 99
        let d2 = 99
        let tone = 0.5
        for (const [px, py, ptone] of pts) {
          let dx = Math.abs(u - px)
          let dy = Math.abs(v - py)
          if (dx > 0.5) dx = 1 - dx
          if (dy > 0.5) dy = 1 - dy
          const dist = Math.hypot(dx, dy)
          if (dist < d1) {
            d2 = d1
            d1 = dist
            tone = ptone
          } else if (dist < d2) {
            d2 = dist
          }
        }
        const edge = d2 - d1
        const isMortar = edge < 0.014
        const grain = ((Math.sin(x * 12.9 + y * 78.2) * 43758.5) % 1 + 1) % 1
        const idx = y * size + x
        const i = idx * 4
        if (isMortar) {
          heights[idx] = 0.12
          const m = 152 + grain * 18
          d[i] = m
          d[i + 1] = m - 2
          d[i + 2] = m - 6
        } else {
          const bevel = Math.min(1, (edge - 0.014) / 0.024)
          heights[idx] = 0.35 + bevel * 0.55 + grain * 0.1
          const base = 86 + tone * 46 + grain * 16
          d[i] = base + 3
          d[i + 1] = base + 2
          d[i + 2] = base
        }
        d[i + 3] = 255
      }
    }
    ctx.putImageData(img, 0, 0)
    const map = new THREE.CanvasTexture(cv)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(9, 1.3)
    map.anisotropy = 4
    const normalMap = heightFieldToNormal(heights, size, 5.2, 9, 1.3)
    return { map, normalMap }
  }

  /** Diagonal cream-and-charcoal checkerboard tile PBR texture + grout normal map (Photos 1, 3, 5, 6) */
  private createCheckerPbr(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
    const size = 512
    const cells = 8
    const step = size / cells
    const cv = document.createElement('canvas')
    cv.width = size
    cv.height = size
    const ctx = cv.getContext('2d')!
    const heights = new Float32Array(size * size)

    ctx.fillStyle = '#e5e2db'
    ctx.fillRect(0, 0, size, size)
    ctx.save()
    ctx.translate(size / 2, size / 2)
    ctx.rotate(Math.PI / 4)
    ctx.translate(-size, -size)
    for (let y = 0; y < cells * 2; y++) {
      for (let x = 0; x < cells * 2; x++) {
        const isDark = (x + y) % 2 === 0
        const jitter = ((x * 19 + y * 31) % 9) - 4
        ctx.fillStyle = isDark
          ? `rgb(${54 + jitter}, ${58 + jitter}, ${66 + jitter})`
          : `rgb(${232 + jitter}, ${228 + jitter}, ${220 + jitter})`
        ctx.fillRect(x * step, y * step, step, step)
        ctx.strokeStyle = 'rgba(20, 24, 30, 0.35)'
        ctx.lineWidth = 3
        ctx.strokeRect(x * step, y * step, step, step)
      }
    }
    ctx.restore()

    // Derive crisp grout heightfield from diagonal coordinates
    const invSqrt2 = Math.SQRT1_2
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const rx = ((x - size / 2) * invSqrt2 + (y - size / 2) * invSqrt2) / step
        const ry = (-(x - size / 2) * invSqrt2 + (y - size / 2) * invSqrt2) / step
        const fx = Math.abs(rx - Math.round(rx))
        const fy = Math.abs(ry - Math.round(ry))
        const grout = fx < 0.045 || fy < 0.045
        heights[y * size + x] = grout ? 0.15 : 0.85
      }
    }

    const map = new THREE.CanvasTexture(cv)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(3.4, 3.4)
    map.anisotropy = 4
    const normalMap = heightFieldToNormal(heights, size, 4.0, 3.4, 3.4)
    return { map, normalMap }
  }

  /** Quiet empty asphalt roundabout texture with crisp white dashed lane lines & yellow zig-zag outer border */
  private createRoundaboutAsphaltTexture(): THREE.CanvasTexture {
    return createCanvasTexture(1024, 1024, (ctx, w, h) => {
      const cx = w / 2
      const cy = h / 2
      ctx.fillStyle = '#32363e'
      ctx.fillRect(0, 0, w, h)
      // Subtle aggregate grain & smooth circular traffic-lane tonal variation
      for (let i = 0; i < 8000; i++) {
        const x = (Math.sin(i * 78.233) * 0.5 + 0.5) * w
        const y = (Math.sin(i * 45.164) * 0.5 + 0.5) * h
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.07)'
        ctx.fillRect(x, y, 2, 2)
      }

      // Subtle worn circular lane sheen
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)'
      ctx.lineWidth = 34
      ctx.beginPath()
      ctx.arc(cx, cy, w * 0.395, 0, Math.PI * 2)
      ctx.stroke()

      // Inner white solid edge line around promenade curb
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.78)'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.arc(cx, cy, w * 0.34, 0, Math.PI * 2)
      ctx.stroke()

      // Middle white dashed circular lane divider (Photo 1!)
      ctx.save()
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)'
      ctx.lineWidth = 6
      ctx.setLineDash([30, 28])
      ctx.beginPath()
      ctx.arc(cx, cy, w * 0.415, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // Iconic yellow zig-zag no-parking edge marking around outer rim (Photo 1!)
      ctx.strokeStyle = '#eab308'
      ctx.lineWidth = 6.5
      ctx.beginPath()
      const zigSteps = 104
      for (let i = 0; i <= zigSteps; i++) {
        const ang = (i / zigSteps) * Math.PI * 2
        const rad = i % 2 === 0 ? w * 0.464 : w * 0.484
        const px = cx + Math.cos(ang) * rad
        const py = cy + Math.sin(ang) * rad
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.stroke()
    })
  }

  /** Stacked narrow horizontal grey slate stone texture + normal map (Photo 2 & 3) */
  private createStackedSlatePbr(): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
    const size = 256
    const rows = 16
    const rh = size / rows
    const cv = document.createElement('canvas')
    cv.width = size
    cv.height = size
    const ctx = cv.getContext('2d')!
    const heights = new Float32Array(size * size)

    ctx.fillStyle = '#4f4c47'
    ctx.fillRect(0, 0, size, size)
    for (let r = 0; r < rows; r++) {
      let x = 0
      while (x < size) {
        const bw = 28 + ((r * 37 + x * 13) % 44)
        const shade = 92 + ((r * 23 + x * 11) % 46)
        ctx.fillStyle = `rgb(${shade + 6}, ${shade + 2}, ${shade - 4})`
        ctx.fillRect(x + 1, r * rh + 1, bw - 2, rh - 2)
        const hVal = 0.55 + ((r * 13 + x * 7) % 10) * 0.04
        for (let py = Math.floor(r * rh) + 1; py < Math.min(size, Math.floor((r + 1) * rh) - 1); py++) {
          for (let px = x + 1; px < Math.min(size, x + bw - 1); px++) {
            heights[py * size + px] = hVal
          }
        }
        x += bw
      }
    }

    const map = new THREE.CanvasTexture(cv)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.repeat.set(3.5, 1.4)
    map.anisotropy = 4
    const normalMap = heightFieldToNormal(heights, size, 4.5, 3.5, 1.4)
    return { map, normalMap }
  }

  /** Black-and-white striped Indonesian road median kerb texture (Photo 3 & 7) */
  private createMedianStripeTexture(): THREE.CanvasTexture {
    const tex = createCanvasTexture(256, 64, (ctx, w, h) => {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#f1f5f9' : '#1e2229'
        ctx.fillRect(i * (w / 8), 0, w / 8, h)
      }
    })
    tex.wrapS = THREE.RepeatWrapping
    tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(2, 1)
    return tex
  }

  /** Metallic silver-white stylized "SIMPANG SIAGA" lettering cutout (Photo 1, 2, 4, 7) */
  private createSimpangSiagaSignTexture(): THREE.CanvasTexture {
    const cv = document.createElement('canvas')
    cv.width = 1024
    cv.height = 240
    const ctx = cv.getContext('2d')!
    ctx.clearRect(0, 0, cv.width, cv.height)

    ctx.save()
    ctx.translate(cv.width / 2, cv.height * 0.58)
    ctx.scale(0.82, 1.32)
    ctx.font = '800 112px "Plus Jakarta Sans", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    // Subtle metallic side extrusion shadow
    ctx.fillStyle = 'rgba(10, 14, 24, 0.92)'
    ctx.fillText('SIMPANG SIAGA', 6, 7)

    // Brushed aluminum-white face
    const grad = ctx.createLinearGradient(0, -58, 0, 58)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.5, '#e2e8f0')
    grad.addColorStop(1, '#94a3b8')
    ctx.fillStyle = grad
    ctx.fillText('SIMPANG SIAGA', 0, 0)
    ctx.lineWidth = 3.5
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.strokeText('SIMPANG SIAGA', 0, 0)
    ctx.restore()

    const tex = new THREE.CanvasTexture(cv)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    return tex
  }

  /** Clean civic Boyolali roadside billboard artwork (inspired by Photo 1) */
  private createBillboardTexture(): THREE.CanvasTexture {
    return createCanvasTexture(512, 300, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, h)
      g.addColorStop(0, '#1d4ed8')
      g.addColorStop(1, '#0f172a')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(18, 18, w - 36, h - 36)
      const inner = ctx.createLinearGradient(18, 18, w - 18, h - 18)
      inner.addColorStop(0, '#1e3a8a')
      inner.addColorStop(1, '#0284c7')
      ctx.fillStyle = inner
      ctx.fillRect(26, 26, w - 52, h - 52)
      ctx.fillStyle = '#fde68a'
      ctx.font = '700 22px monospace'
      ctx.textAlign = 'center'
      ctx.fillText('KABUPATEN BOYOLALI', w / 2, 92)
      ctx.fillStyle = '#ffffff'
      ctx.font = '800 44px sans-serif'
      ctx.fillText('SIMPANG SIAGA', w / 2, 156)
      ctx.fillStyle = '#e0f2fe'
      ctx.font = '600 20px sans-serif'
      ctx.fillText('Kota Susu · Jawa Tengah', w / 2, 206)
    })
  }

  private async loadSimpangLimaGlb() {
    const loader = new GLTFLoader()
    const mats = getMaterials()
    const checkerPbr = this.createCheckerPbr()
    const polyStonePbr = this.createPolygonalStonePbr()
    const slatePbr = this.createStackedSlatePbr()
    const roadTex = this.createRoundaboutAsphaltTexture()
    const medianTex = this.createMedianStripeTexture()
    const signTex = this.createSimpangSiagaSignTexture()
    const billboardTex = this.createBillboardTexture()

    try {
      const gltf = await loader.loadAsync('/models/simpang-lima-boyolali.glb')
      const root = gltf.scene
      // Orient monument so the soaring cantilevered prow & SIMPANG SIAGA face the camera heroically
      root.rotation.y = 0.24

      const layerOrder = [
        'Layer0_JalanDanTrotoar',
        'Layer1_TamanDanPedestal',
        'Layer2_TebingBatuDanTulisan',
        'Layer3_PatungKudaArjunaWiwaha',
        'Layer4_LampuDanKotaBoyolali',
      ]

      layerOrder.forEach((name) => {
        const node = root.getObjectByName(name)
        if (node instanceof THREE.Group) {
          this.layers.push(node)
        }
      })

      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        obj.castShadow = true
        obj.receiveShadow = true

        const mat = obj.material as THREE.MeshStandardMaterial
        const matName = mat?.name || ''

        // Replaced by the instanced planting above
        if (matName === 'sl_gold_grass') {
          obj.visible = false
          return
        }

        if (obj.name === 'jalan_bundaran_aspal') {
          obj.material = new THREE.MeshStandardMaterial({
            map: roadTex,
            normalMap: mats.asphalt.normalMap,
            normalScale: new THREE.Vector2(0.5, 0.5),
            roughness: 0.82,
            metalness: 0.05,
          })
          obj.castShadow = false
          return
        }

        if (obj.name.startsWith('jalan_cabang_')) {
          obj.material = mats.asphalt
          obj.castShadow = false
          return
        }

        if (obj.name.startsWith('median_jalan_')) {
          obj.material = new THREE.MeshStandardMaterial({
            map: medianTex,
            roughness: 0.82,
          })
          return
        }

        if (obj.name === 'trotoar_catur') {
          obj.material = new THREE.MeshStandardMaterial({
            map: checkerPbr.map,
            normalMap: checkerPbr.normalMap,
            normalScale: new THREE.Vector2(0.75, 0.75),
            roughness: 0.68,
            metalness: 0.06,
          })
          return
        }

        if (obj.name.startsWith('tulisan_simpang_siaga_')) {
          obj.material = new THREE.MeshStandardMaterial({
            map: signTex,
            transparent: true,
            alphaTest: 0.2,
            roughness: 0.22,
            metalness: 0.55,
            emissive: new THREE.Color('#f1f5f9'),
            emissiveMap: signTex,
            emissiveIntensity: 0.4,
          })
          obj.castShadow = false
          return
        }

        if (obj.name === 'baliho_wajah') {
          obj.material = new THREE.MeshStandardMaterial({
            map: billboardTex,
            roughness: 0.45,
          })
          obj.castShadow = false
          return
        }

        if (matName === 'sl_wall_poly') {
          mat.map = polyStonePbr.map
          mat.normalMap = polyStonePbr.normalMap
          mat.normalScale = new THREE.Vector2(1.15, 1.15)
        } else if (matName === 'sl_slate') {
          mat.map = slatePbr.map
          mat.normalMap = slatePbr.normalMap
          mat.normalScale = new THREE.Vector2(1.0, 1.0)
        } else if (matName === 'sl_cliff') {
          mat.map = mats.rock.map
          mat.normalMap = mats.rock.normalMap
          mat.normalScale = new THREE.Vector2(1.5, 1.5)
          mat.color = new THREE.Color('#24262b')
        } else if (matName === 'sl_bronze' || matName === 'sl_bronze_dark') {
          // Subtle cast-bronze micro-patina normal detail so sunlight glints realistically off the horses
          mat.normalMap = mats.plaster.normalMap
          mat.normalScale = new THREE.Vector2(0.32, 0.32)
        } else if (matName === 'sl_lawn' || matName === 'sl_hedge') {
          mat.map = mats.grass.map
          mat.normalMap = mats.grass.normalMap
          mat.color = new THREE.Color(matName === 'sl_hedge' ? '#8fa877' : '#d3e0b4')
        } else if (matName === 'sl_outer_walk' || matName === 'sl_curb') {
          mat.map = photoTexture('/textures/pbr/concrete_pavement_diff.webp', true, true, 8, matName === 'sl_curb' ? 2 : 6)
          mat.normalMap = photoTexture('/textures/pbr/concrete_pavement_nor.webp', false, true, 8, matName === 'sl_curb' ? 2 : 6)
          mat.color = new THREE.Color('#ffffff')
          mat.roughness = 0.92
        } else if (matName === 'sl_town_cream' || matName === 'sl_town_warm') {
          mat.map = photoTexture('/textures/pbr/painted_plaster_wall_diff.webp', true, true, 8, 2)
          mat.normalMap = photoTexture('/textures/pbr/painted_plaster_wall_nor.webp', false, true, 8, 2)
          mat.normalScale = new THREE.Vector2(0.8, 0.8)
        } else if (matName === 'sl_town_roof') {
          mat.map = mats.terracotta.map
          mat.normalMap = mats.terracotta.normalMap
        } else if (matName === 'sl_lamp_glow') {
          mat.emissiveIntensity = 2.6
          obj.castShadow = false
        }
      })

      for (const layer of this.layers) mergeByMaterial(layer)
      this.group.add(root)
    } catch (err) {
      console.error('Failed to load /models/simpang-lima-boyolali.glb:', err)
    }
  }

  update(progress: number, _time: number) {
    this.layers.forEach((layer, idx) => {
      const lp = layerProgress('worldAi', progress, idx)
      applyLayerReveal(layer, lp, 0, idx === 0 ? 0.3 : 1.05)
    })
    this.moatWater.mesh.visible = layerProgress('worldAi', progress, 1) > 0.25
  }
}
