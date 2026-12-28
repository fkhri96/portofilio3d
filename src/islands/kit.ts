import * as THREE from 'three'

/** Deterministic pseudo-random helper so procedural geometry is stable across reloads */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface IslandHullOptions {
  radius: number
  depth: number
  grassColor?: string
  rockColor?: string
  trimColor?: string
  seed?: number
  floatingShards?: number
}

/**
 * Builds a stylized floating island base with faceted rocky underside,
 * lush flat-shaded top plateau, rim stones, and orbiting rock shards below.
 */
export function createFloatingIslandBase(opts: IslandHullOptions): THREE.Group {
  const {
    radius,
    depth,
    grassColor = '#5b9e56',
    rockColor = '#6b5c52',
    trimColor = '#7d6d60',
    seed = 42,
    floatingShards = 6,
  } = opts

  const rand = mulberry32(seed)
  const group = new THREE.Group()

  // Tapered craggy rocky underside
  const rockGeo = new THREE.ConeGeometry(radius * 0.96, depth, 11, 4)
  rockGeo.rotateX(Math.PI)
  rockGeo.translate(0, -depth * 0.5 - 0.15, 0)
  const pos = rockGeo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const dist = Math.hypot(x, z)
    if (dist > 0.25 && y < -0.3) {
      const jitter = 0.84 + rand() * 0.32
      pos.setX(i, x * jitter)
      pos.setZ(i, z * jitter)
    }
  }
  rockGeo.computeVertexNormals()
  const rockMat = new THREE.MeshStandardMaterial({
    color: rockColor,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
  })
  const rockMesh = new THREE.Mesh(rockGeo, rockMat)
  rockMesh.castShadow = true
  rockMesh.receiveShadow = true
  group.add(rockMesh)

  // Secondary rocky ledge collar for stylized silhouette
  const collarGeo = new THREE.CylinderGeometry(radius * 0.99, radius * 0.9, 0.72, 11)
  collarGeo.translate(0, -0.32, 0)
  const cPos = collarGeo.attributes.position
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i)
    const z = cPos.getZ(i)
    if (Math.hypot(x, z) > 0.2) {
      const f = 0.94 + rand() * 0.12
      cPos.setX(i, x * f)
      cPos.setZ(i, z * f)
    }
  }
  collarGeo.computeVertexNormals()
  const collar = new THREE.Mesh(
    collarGeo,
    new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.88, flatShading: true }),
  )
  collar.castShadow = true
  collar.receiveShadow = true
  group.add(collar)

  // Lush grass cap
  const topGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 1.02, 0.42, 14)
  topGeo.translate(0, 0.04, 0)
  const topMesh = new THREE.Mesh(
    topGeo,
    new THREE.MeshStandardMaterial({ color: grassColor, roughness: 0.85, flatShading: true }),
  )
  topMesh.receiveShadow = true
  topMesh.castShadow = true
  group.add(topMesh)

  // Orbiting rock shards underneath
  const shardGeo = new THREE.DodecahedronGeometry(0.5, 0)
  for (let i = 0; i < floatingShards; i++) {
    const ang = (i / floatingShards) * Math.PI * 2 + rand() * 0.6
    const dist = radius * (0.45 + rand() * 0.65)
    const shard = new THREE.Mesh(shardGeo, rockMat)
    const s = 0.45 + rand() * 0.95
    shard.scale.set(s, s * (0.7 + rand() * 0.8), s)
    shard.position.set(
      Math.cos(ang) * dist,
      -depth * (0.35 + rand() * 0.65),
      Math.sin(ang) * dist,
    )
    shard.rotation.set(rand() * 3, rand() * 3, rand() * 3)
    shard.castShadow = true
    group.add(shard)
  }

  return group
}

/** Stylized pine/foliage tree with layered low-poly cones */
export function createStylizedTree(
  scale = 1,
  foliageHex = '#3f8a4c',
  trunkHex = '#6b4730',
): THREE.Group {
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.2, 0.95, 6),
    new THREE.MeshStandardMaterial({ color: trunkHex, roughness: 0.9, flatShading: true }),
  )
  trunk.position.y = 0.45
  trunk.castShadow = true
  trunk.receiveShadow = true
  g.add(trunk)

  const leafMat = new THREE.MeshStandardMaterial({
    color: foliageHex,
    roughness: 0.82,
    flatShading: true,
  })
  const tiers = [
    { r: 0.85, h: 1.05, y: 1.25 },
    { r: 0.66, h: 0.95, y: 1.85 },
    { r: 0.42, h: 0.78, y: 2.38 },
  ]
  for (const t of tiers) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), leafMat)
    cone.position.y = t.y
    cone.castShadow = true
    cone.receiveShadow = true
    g.add(cone)
  }
  g.scale.setScalar(scale)
  return g
}

/** Round stylized deciduous / Nusantara tree */
export function createRoundTree(scale = 1, leafHex = '#4ea352'): THREE.Group {
  const g = new THREE.Group()
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.19, 1.1, 6),
    new THREE.MeshStandardMaterial({ color: '#70492e', roughness: 0.9, flatShading: true }),
  )
  trunk.position.y = 0.55
  trunk.castShadow = true
  g.add(trunk)

  const leafMat = new THREE.MeshStandardMaterial({
    color: leafHex,
    roughness: 0.84,
    flatShading: true,
  })
  const puffs = [
    [0, 1.48, 0, 0.72],
    [0.42, 1.32, 0.2, 0.48],
    [-0.38, 1.36, -0.18, 0.52],
    [0.12, 1.78, -0.15, 0.44],
  ]
  for (const [x, y, z, r] of puffs) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat)
    m.position.set(x, y, z)
    m.castShadow = true
    m.receiveShadow = true
    g.add(m)
  }
  g.scale.setScalar(scale)
  return g
}

/** Warm wooden lantern post with glowing bulb */
export function createLanternPost(height = 2.1, lightColor = '#ffbe6b', addPointLight = false): THREE.Group {
  const g = new THREE.Group()
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3c27', roughness: 0.88, flatShading: true })
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.085, height, 6), woodMat)
  post.position.y = height / 2
  post.castShadow = true
  g.add(post)

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.07, 0.07), woodMat)
  arm.position.set(0.22, height - 0.1, 0)
  g.add(arm)

  const glowMat = new THREE.MeshStandardMaterial({
    color: lightColor,
    emissive: lightColor,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  })
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat)
  lantern.position.set(0.42, height - 0.3, 0)
  g.add(lantern)

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 6), woodMat)
  cap.position.set(0.42, height - 0.13, 0)
  g.add(cap)

  if (addPointLight) {
    const pt = new THREE.PointLight(lightColor, 2.4, 9, 1.6)
    pt.position.set(0.42, height - 0.35, 0)
    g.add(pt)
  }
  return g
}

/** Creates a crisp CanvasTexture for signs, screens, or framed boards */
export function createCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const ctx = cv.getContext('2d')!
  draw(ctx, w, h)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Animates a 5-layer building group smoothly from hidden to grounded (progress 0..1) */
export function applyLayerReveal(layer: THREE.Group, p: number, baseY = 0, dropHeight = 1.6) {
  if (p <= 0.002) {
    layer.visible = false
    return
  }
  layer.visible = true
  const s = 0.08 + 0.92 * p
  layer.scale.set(s, s, s)
  layer.position.y = baseY + (1 - p) * dropHeight
}
