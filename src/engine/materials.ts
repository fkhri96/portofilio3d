import * as THREE from 'three'
import { photoTexture } from '../world/PhotoAssets'

export interface PbrMaterialSet {
  grass: THREE.MeshStandardMaterial
  rock: THREE.MeshStandardMaterial
  andesite: THREE.MeshStandardMaterial
  teakWood: THREE.MeshStandardMaterial
  darkWood: THREE.MeshStandardMaterial
  terracotta: THREE.MeshStandardMaterial
  plaster: THREE.MeshStandardMaterial
  asphalt: THREE.MeshStandardMaterial
  brushedBrass: THREE.MeshStandardMaterial
  glass: THREE.MeshPhysicalMaterial
  waterRipple: THREE.CanvasTexture
  mistPuff: THREE.CanvasTexture
}

function hash2(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123
  return n - Math.floor(n)
}

function tileableNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq
  const y = v * freq
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const x0 = ((ix % freq) + freq) % freq
  const x1 = (x0 + 1) % freq
  const y0 = ((iy % freq) + freq) % freq
  const y1 = (y0 + 1) % freq

  const a = hash2(x0, y0, seed)
  const b = hash2(x1, y0, seed)
  const c = hash2(x0, y1, seed)
  const d = hash2(x1, y1, seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}

function fbmTile(u: number, v: number, baseFreq: number, seed: number, octaves = 4): number {
  let sum = 0
  let amp = 0.5
  let freq = baseFreq
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += tileableNoise(u, v, freq, seed + i * 19) * amp
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

/** Converts a grayscale Float32 height buffer into a real tangent-space Normal Map CanvasTexture */
function heightToNormalTexture(
  heights: Float32Array,
  size: number,
  strength: number,
  repeat = 1,
): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const data = img.data

  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)]

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength
      const dz = 1.0
      const invLen = 1 / Math.hypot(dx, dy, dz)
      const i = (y * size + x) * 4
      data[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255)
      data[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255)
      data[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255)
      data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(cv)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.anisotropy = 4
  return tex
}

function makePbrTexturePair(
  size: number,
  repeat: number,
  normalStrength: number,
  sample: (u: number, v: number) => [number, number, number, number], // r,g,b (0..255), height (0..1)
): { map: THREE.CanvasTexture; normalMap: THREE.CanvasTexture } {
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const data = img.data
  const heights = new Float32Array(size * size)

  for (let y = 0; y < size; y++) {
    const v = y / size
    for (let x = 0; x < size; x++) {
      const u = x / size
      const [r, g, b, h] = sample(u, v)
      const idx = y * size + x
      heights[idx] = h
      const i = idx * 4
      data[i] = Math.min(255, Math.max(0, Math.round(r)))
      data[i + 1] = Math.min(255, Math.max(0, Math.round(g)))
      data[i + 2] = Math.min(255, Math.max(0, Math.round(b)))
      data[i + 3] = 255
    }
  }

  ctx.putImageData(img, 0, 0)
  const map = new THREE.CanvasTexture(cv)
  map.colorSpace = THREE.SRGBColorSpace
  map.wrapS = THREE.RepeatWrapping
  map.wrapT = THREE.RepeatWrapping
  map.repeat.set(repeat, repeat)
  map.anisotropy = 4

  const normalMap = heightToNormalTexture(heights, size, normalStrength, repeat)
  return { map, normalMap }
}

function makeMistTexture(size = 256): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = size
  cv.height = size
  const ctx = cv.getContext('2d')!
  const img = ctx.createImageData(size, size)
  const d = img.data
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size
      const v = y / size
      const dx = (u - 0.5) * 2
      const dy = (v - 0.5) * 2
      const r = Math.hypot(dx, dy)
      const radial = Math.max(0, 1 - r)
      const soft = radial * radial * (3 - 2 * radial)
      const n = fbmTile(u, v, 4, 91, 4)
      const alpha = Math.max(0, Math.min(1, soft * (0.45 + 0.75 * n)))
      const i = (y * size + x) * 4
      d[i] = 255
      d[i + 1] = 255
      d[i + 2] = 255
      d[i + 3] = Math.round(alpha * 255)
    }
  }
  ctx.putImageData(img, 0, 0)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

let cached: PbrMaterialSet | null = null

export function getMaterials(): PbrMaterialSet {
  if (cached) return cached

  // 4. Warm Javanese Teak Wood (Kayu Jati)
  const teakPair = makePbrTexturePair(256, 4, 3.0, (u, v) => {
    const warp = fbmTile(u, v, 4, 41, 3) * 0.18
    const ring = Math.sin((u * 16 + warp * 12) * Math.PI * 2) * 0.5 + 0.5
    const fine = fbmTile(u, v, 24, 83, 2)
    const h = ring * 0.55 + fine * 0.45
    return [110 + h * 58, 68 + h * 38, 40 + h * 24, h]
  })

  // 8. Tileable Water Ripple Normal Map
  const wSize = 256
  const wHeights = new Float32Array(wSize * wSize)
  for (let y = 0; y < wSize; y++) {
    const v = y / wSize
    for (let x = 0; x < wSize; x++) {
      const u = x / wSize
      wHeights[y * wSize + x] =
        fbmTile(u, v, 6, 211, 4) * 0.6 + fbmTile(u, v, 16, 223, 3) * 0.4
    }
  }
  const waterRipple = heightToNormalTexture(wHeights, wSize, 4.5, 1)

  const mistPuff = makeMistTexture(256)

  cached = {
    grass: new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(1.1, 1.18, 0.86),
      map: photoTexture('/textures/pbr/leafy_grass_diff.webp', true, true, 8, 22),
      normalMap: photoTexture('/textures/pbr/leafy_grass_nor.webp', false, true, 8, 22),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.9,
      metalness: 0.0,
    }),
    rock: new THREE.MeshStandardMaterial({
      map: photoTexture('/textures/pbr/rock_face_03_diff.webp', true, true, 8, 6),
      normalMap: photoTexture('/textures/pbr/rock_face_03_nor.webp', false, true, 8, 6),
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.92,
      metalness: 0.05,
    }),
    andesite: new THREE.MeshStandardMaterial({
      map: photoTexture('/textures/pbr/stone_tile_wall_diff.webp', true, true, 8, 5),
      normalMap: photoTexture('/textures/pbr/stone_tile_wall_nor.webp', false, true, 8, 5),
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.8,
      metalness: 0.06,
    }),
    teakWood: new THREE.MeshStandardMaterial({
      map: teakPair.map,
      normalMap: teakPair.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.68,
      metalness: 0.04,
    }),
    darkWood: new THREE.MeshStandardMaterial({
      map: teakPair.map,
      normalMap: teakPair.normalMap,
      color: new THREE.Color('#6b4832'),
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.74,
      metalness: 0.04,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(1.0, 0.72, 0.62),
      map: photoTexture('/textures/pbr/clay_roof_tiles_02_diff.webp', true, true, 8, 3),
      normalMap: photoTexture('/textures/pbr/clay_roof_tiles_02_nor.webp', false, true, 8, 3),
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.76,
      metalness: 0.04,
    }),
    plaster: new THREE.MeshStandardMaterial({
      color: new THREE.Color().setRGB(1.05, 1.04, 1.0),
      map: photoTexture('/textures/pbr/white_plaster_02_diff.webp', true, true, 8, 3),
      normalMap: photoTexture('/textures/pbr/white_plaster_02_nor.webp', false, true, 8, 3),
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.82,
      metalness: 0.02,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      map: photoTexture('/textures/pbr/asphalt_02_diff.webp', true, true, 8, 8),
      normalMap: photoTexture('/textures/pbr/asphalt_02_nor.webp', false, true, 8, 8),
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.84,
      metalness: 0.05,
    }),
    brushedBrass: new THREE.MeshStandardMaterial({
      color: '#d9a452',
      roughness: 0.26,
      metalness: 0.86,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: '#dbeafe',
      roughness: 0.1,
      metalness: 0.08,
      transmission: 0.68,
      ior: 1.45,
      thickness: 0.4,
      transparent: true,
      opacity: 0.65,
    }),
    waterRipple,
    mistPuff,
  }

  return cached
}
