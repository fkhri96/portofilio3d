import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { layerProgress } from '../film/journey'
import { RealisticWater } from '../fx/Water'
import {
  createMossyBoulder,
  createRealisticTree,
  createStreetLamp,
  createTropicalFern,
} from '../world/Foliage'
import { BOYOLALI_SITES } from '../world/Terrain'
import { applyLayerReveal } from './kit'

const WATERFALL_VERT = /* glsl */ `
  varying vec2 vUv;
  varying float vBend;
  void main() {
    vUv = uv;
    vec3 p = position;
    // Curve water forward naturally over the cliff lip (uv.y = 1 top -> 0 bottom)
    float drop = 1.0 - uv.y;
    p.z += sin(drop * 1.57) * 2.15 + drop * drop * 0.85;
    // Subtle organic horizontal undulation
    p.x += sin(uv.y * 12.0 + uv.x * 5.0) * 0.08 * drop;
    vBend = drop;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const WATERFALL_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  varying vec2 vUv;
  varying float vBend;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.5);
    return fract(p.x * p.y);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * vec2(2.05, 1.95) + vec2(3.1, 1.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // High-velocity vertical cascading water streaks (top -> bottom)
    vec2 uvMain = vec2(vUv.x * 7.5, vUv.y * 4.2 + uTime * uSpeed);
    vec2 uvFine = vec2(vUv.x * 16.0, vUv.y * 8.0 + uTime * uSpeed * 1.48);
    float s1 = fbm(uvMain);
    float s2 = fbm(uvFine + vec2(s1 * 0.4, 0.0));
    float streaks = s1 * 0.62 + s2 * 0.38;

    // Soft feathered horizontal edges so waterfall blends seamlessly into wet cliff rock
    float edgeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float topLip = smoothstep(1.0, 0.9, vUv.y);
    float bottomPlunge = smoothstep(0.0, 0.12, vUv.y);

    // Rich frothy white foam crests + clear Sumatran jade-cyan glacial water core
    float foam = smoothstep(0.36, 0.78, streaks + (1.0 - vUv.y) * 0.24 + (1.0 - edgeX) * 0.15);
    float lipFoam = smoothstep(0.84, 0.98, vUv.y) * 0.75;
    float plungeFoam = smoothstep(0.24, 0.02, vUv.y) * 0.9;
    float totalFoam = clamp(foam + lipFoam + plungeFoam, 0.0, 1.0);

    vec3 waterCore = vec3(0.46, 0.84, 0.88);
    vec3 foamWhite = vec3(0.96, 0.99, 1.0);
    vec3 col = mix(waterCore, foamWhite, totalFoam);

    // Sunlit sparkling mist highlights
    float sparkle = pow(max(0.0, s2), 3.0) * 0.35;
    col += vec3(sparkle);

    float alpha = edgeX * (0.48 + totalFoam * 0.48) * (0.35 + 0.65 * topLip) * (0.35 + 0.65 * bottomPlunge);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
  }
`

function buildStratifiedCliffWall(mats: ReturnType<typeof getMaterials>): THREE.Group {
  const cliff = new THREE.Group()
  cliff.name = 'TebingLembahAnai'

  // Curved volcanic amphitheater rock wall rising 22m behind the waterfall plunge pool
  const geo = new THREE.PlaneGeometry(34, 23, 54, 34)
  const pos = geo.attributes.position
  const colors = new Float32Array(pos.count * 3)

  const cWetBasalt = new THREE.Color('#1c2026')
  const cDryBasalt = new THREE.Color('#474a50')
  const cMoss = new THREE.Color('#2d5e2c')
  const cBrightMoss = new THREE.Color('#5a8f3a')
  const tmp = new THREE.Color()

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i) + 10.5 // -1 .. 22
    const u = x / 17 // -1..1
    const v = (y + 1) / 23 // 0..1

    // Curve amphitheater inward toward the lagoon & taper top ridge organically
    const curveZ = u * u * 7.2
    // Horizontal volcanic rock strata ledges + craggy fissures
    const strata = Math.sin(y * 1.35 + Math.sin(x * 0.32) * 1.4) * 0.65
    const crag =
      Math.sin(x * 0.55 + y * 0.42) * 0.85 + Math.cos(x * 1.2 - y * 0.9) * 0.42
    // Carve slight vertical notch at center (x ≈ 0) where the main waterfall plunges!
    const channel = Math.exp(-(x * x) / 14.0)
    const rimDrop = v > 0.86 ? (v - 0.86) * (v - 0.86) * 140 : 0
    const z = curveZ + strata + crag - channel * 1.45 - rimDrop * 0.25

    // Organic jagged cliff skyline at top
    const topNotch =
      v > 0.85
        ? (Math.sin(x * 0.25) * 1.6 + Math.cos(x * 0.65) * 0.85 - channel * 1.8) *
          ((v - 0.85) / 0.15)
        : 0

    pos.setXYZ(i, x, y + topNotch, z)

    // Realistic color blending: glistening dark wet basalt behind waterfall, mossy green on outer rock ledges!
    const wetZone = Math.exp(-(x * x) / 24.0)
    const mossAmount =
      (1 - wetZone * 0.85) *
      Math.max(0, Math.min(1, 0.35 + Math.sin(x * 0.4 + y * 0.6) * 0.35 + v * 0.45))
    tmp.copy(cDryBasalt).lerp(cWetBasalt, wetZone * 0.9)
    tmp.lerp(cMoss, mossAmount * 0.72)
    if (v > 0.72 && wetZone < 0.45) {
      tmp.lerp(cBrightMoss, ((v - 0.72) / 0.28) * 0.6)
    }

    colors[i * 3] = tmp.r
    colors[i * 3 + 1] = tmp.g
    colors[i * 3 + 2] = tmp.b
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.computeVertexNormals()

  const cliffMat = new THREE.MeshStandardMaterial({
    normalMap: mats.rock.normalMap,
    normalScale: new THREE.Vector2(1.45, 1.45),
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.08,
  })
  const cliffMesh = new THREE.Mesh(geo, cliffMat)
  cliffMesh.castShadow = true
  cliffMesh.receiveShadow = true
  cliff.add(cliffMesh)

  // Glistening dark wet basalt backing right behind the main waterfall curtain
  const wetBackMat = new THREE.MeshStandardMaterial({
    color: '#1b2026',
    normalMap: mats.rock.normalMap,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughness: 0.18,
    metalness: 0.22,
  })
  const wetBack = new THREE.Mesh(new THREE.BoxGeometry(6.4, 20.5, 1.8), wetBackMat)
  wetBack.position.set(0, 9.2, -1.6)
  cliff.add(wetBack)

  // Dense Sumatran rainforest trees & ferns crowning the top & rocky ledges of Lembah Anai cliff!
  const crownTrees: [number, number, number, number][] = [
    [-11.5, 19.6, 2.2, 1.5],
    [-7.2, 20.4, 0.2, 1.65],
    [-3.6, 19.8, -1.4, 1.35],
    [3.8, 19.9, -1.2, 1.45],
    [7.8, 20.5, 0.5, 1.6],
    [12.0, 19.4, 2.5, 1.5],
    [-14.2, 11.5, 5.2, 1.35],
    [13.8, 12.0, 5.4, 1.3],
  ]
  crownTrees.forEach(([tx, ty, tz, s], idx) => {
    const tr = createRealisticTree(s, 'broad', (idx % 3 - 1) * 0.25)
    tr.position.set(tx, ty, tz)
    cliff.add(tr)
  })

  // Lush hanging ferns jutting out of mossy cliff ledges flanking the cascade
  const fernSpots: [number, number, number, number][] = [
    [-4.8, 14.2, 0.8, 1.4],
    [-5.6, 9.4, 1.6, 1.6],
    [-4.2, 4.8, 1.4, 1.5],
    [4.6, 15.0, 0.8, 1.4],
    [5.4, 10.2, 1.7, 1.65],
    [4.5, 5.2, 1.5, 1.5],
    [-8.5, 6.2, 3.2, 1.7],
    [8.4, 6.6, 3.3, 1.6],
  ]
  for (const [fx, fy, fz, s] of fernSpots) {
    const f = createTropicalFern(s)
    f.position.set(fx, fy, fz)
    f.rotation.x = 0.28
    cliff.add(f)
  }

  return cliff
}

/** Iconic Dutch-era weathered stone arch viaduct beside Air Terjun Lembah Anai, Padang */
function buildLembahAnaiStoneBridge(mats: ReturnType<typeof getMaterials>): THREE.Group {
  const g = new THREE.Group()
  g.name = 'JembatanBatuLembahAnai'

  const stoneMat = mats.andesite.clone()
  stoneMat.color = new THREE.Color('#6f6c66')
  const trimMat = mats.andesite.clone()
  trimMat.color = new THREE.Color('#9e988c')

  // Deck slab spanning across the mossy river edge
  const deck = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.62, 3.2), trimMat)
  deck.position.set(0, 3.9, 0)
  deck.castShadow = true
  deck.receiveShadow = true
  g.add(deck)

  // Low weathered stone parapet balustrades on both edges
  for (const sz of [-1.42, 1.42]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.72, 0.28), stoneMat)
    rail.position.set(0, 4.55, sz)
    rail.castShadow = true
    g.add(rail)
    for (let i = -3; i <= 3; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.92, 0.42), trimMat)
      post.position.set(i * 2.6, 4.65, sz)
      g.add(post)
    }
  }

  // 4 Massive stone piers + 3 semicircular masonry arches spanning between piers
  const pierXs = [-7.8, -2.6, 2.6, 7.8]
  for (const px of pierXs) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, 5.2, 3.1), stoneMat)
    pier.position.set(px, 1.35, 0)
    pier.castShadow = true
    pier.receiveShadow = true
    g.add(pier)
  }

  // Extruded masonry arch spandrels between each pair of piers
  const archShape = new THREE.Shape()
  archShape.moveTo(-2.6, 0)
  archShape.lineTo(-2.6, 2.35)
  archShape.lineTo(2.6, 2.35)
  archShape.lineTo(2.6, 0)
  archShape.absarc(0, 0, 2.02, 0, Math.PI, false)
  archShape.closePath()
  const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 2.85, bevelEnabled: false })
  archGeo.translate(0, 0, -1.425)

  for (const ax of [-5.2, 0, 5.2]) {
    const arch = new THREE.Mesh(archGeo, stoneMat)
    arch.position.set(ax, 1.55, 0)
    arch.castShadow = true
    arch.receiveShadow = true
    g.add(arch)
  }

  return g
}

/**
 * Stop 04 — Air Terjun Lembah Anai (Padang, Sumatera Barat) · Showcase Dunia Roblox Ael
 * Menggantikan Waduk Cengklik dengan lanskap realistis Air Terjun Lembah Anai Padang:
 * - Tebing basal berlumut 22m dengan hutan tropis & pakis menjuntai
 * - Shader air terjun multi-lapis berkecepatan tinggi + kolam toska refleksi Fresnel
 * - Kabut percikan air yang terus mengepul naik & riak buih putih
 * - Jembatan batu melengkung ikonik Lembah Anai, dermaga kayu jati, sampan, Gudang Supri & Bengkel Garo
 */
export class RobloxIsland {
  readonly group = new THREE.Group()
  readonly water: RealisticWater
  private readonly layers: THREE.Group[] = []
  private readonly boat = new THREE.Group()
  private readonly splashRings: THREE.Mesh[] = []
  private readonly mistPuffs: { mesh: THREE.Mesh; offset: number; bx: number; bz: number }[] = []
  private readonly waterfallMats: THREE.ShaderMaterial[] = []

  constructor() {
    const mats = getMaterials()

    // 1. Crystal Emerald-Turquoise Plunge Pool (Kolam Air Terjun Lembah Anai, Padang)
    this.water = new RealisticWater({
      width: 54,
      depth: 46,
      rippleNormal: mats.waterRipple,
      deepColor: new THREE.Color('#09333c'),
      shallowColor: new THREE.Color('#1d8080'),
    })
    this.water.mesh.position.copy(BOYOLALI_SITES.cengklikWater)
    this.group.add(this.water.mesh)

    // 2. Towering 22m Lembah Anai Waterfall Cliff & Multi-Stream GLSL Cascades (always standing!)
    const fallsAnchor = new THREE.Group()
    fallsAnchor.position.set(
      BOYOLALI_SITES.cengklikWater.x - 4.5,
      BOYOLALI_SITES.cengklikWater.y,
      BOYOLALI_SITES.cengklikWater.z - 14.5,
    )
    fallsAnchor.rotation.y = 0.24
    this.group.add(fallsAnchor)

    fallsAnchor.add(buildStratifiedCliffWall(mats))

    // Main Wide Plunging Waterfall Curtain + 2 Side Ledge Cascades
    const streams: [number, number, number, number, number, number][] = [
      // [x, yCenter, z, width, height, speed]
      [0.0, 9.8, -0.35, 4.9, 20.2, 1.55],
      [-3.1, 8.2, 0.25, 1.55, 16.8, 1.32],
      [3.2, 7.6, 0.35, 1.35, 15.6, 1.42],
    ]
    for (const [sx, sy, sz, sw, sh, spd] of streams) {
      const wfMat = new THREE.ShaderMaterial({
        vertexShader: WATERFALL_VERT,
        fragmentShader: WATERFALL_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: spd },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
      this.waterfallMats.push(wfMat)
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh, 16, 28), wfMat)
      ribbon.position.set(sx, sy, sz)
      fallsAnchor.add(ribbon)
    }

    // Concentric white churning plunge-pool foam rings at the waterfall splash base
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1 + i * 0.4, 2.3 + i * 0.5, 32),
        new THREE.MeshBasicMaterial({
          color: '#f0fdff',
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.set(0, 0.08 + i * 0.015, 2.75)
      this.splashRings.push(ring)
      fallsAnchor.add(ring)
    }

    // Billowing rising waterfall spray & mist cloud continuously drifting up from the splash zone!
    for (let i = 0; i < 14; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mats.mistPuff,
        color: '#eefcff',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      })
      const size = 4.2 + (i % 4) * 1.4
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.85), mMat)
      const bx = ((i % 5) - 2) * 1.85
      const bz = 2.6 + (i % 3) * 1.15
      puff.position.set(bx, 1.4, bz)
      this.mistPuffs.push({ mesh: puff, offset: i / 14, bx, bz })
      fallsAnchor.add(puff)
    }

    // Scattered natural mossy volcanic boulders around the plunge pool edge
    const boulderSpecs: [number, number, number, number][] = [
      [-6.8, 0.3, 4.8, 1.75],
      [-4.6, 0.1, 6.2, 1.25],
      [6.4, 0.35, 4.5, 1.9],
      [8.2, 0.2, 6.8, 1.35],
      [-9.2, 0.6, 7.6, 2.1],
      [4.5, -0.05, 8.2, 1.1],
    ]
    boulderSpecs.forEach(([bx, by, bz, r], idx) => {
      const b = createMossyBoulder(r, idx * 1.9 + 1)
      b.position.set(bx, by, bz)
      fallsAnchor.add(b)
    })

    // 3. Shoreline Heritage Stone Bridge, Timber Viewing Pier & Roblox World Showcase
    const shoreRoot = new THREE.Group()
    shoreRoot.position.copy(BOYOLALI_SITES.cengklikShore)
    this.group.add(shoreRoot)

    // LAYER 0: Mossy Stone Riverside Embankment + Iconic Lembah Anai Stone Arch Bridge
    const l0 = new THREE.Group()
    const quay = new THREE.Mesh(new THREE.BoxGeometry(9.6, 1.45, 10.2), mats.andesite)
    quay.position.set(1.2, -0.45, 0)
    quay.receiveShadow = true
    quay.castShadow = true
    l0.add(quay)

    const bridge = buildLembahAnaiStoneBridge(mats)
    bridge.position.set(-13.5, -0.85, -7.2)
    bridge.rotation.y = 0.52
    l0.add(bridge)

    // Lush riverbank ferns & mossy rocks lining the stone quay
    for (let i = 0; i < 6; i++) {
      const fern = createTropicalFern(0.95 + (i % 3) * 0.25)
      fern.position.set(-3.2 + (i % 2) * 7.8, 0.25, -4.2 + i * 1.65)
      l0.add(fern)
    }
    shoreRoot.add(l0)
    this.layers.push(l0)

    // LAYER 1: Weathered Teak Viewing Pier + Hand-Carved Wooden Sampan Boat + Gudang Supri
    const l1 = new THREE.Group()
    for (let i = 0; i < 12; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.1, 0.44), mats.teakWood)
      plank.position.set(-3.4 - i * 0.5, -0.34, -0.5)
      plank.rotation.y = Math.PI / 2
      plank.castShadow = true
      plank.receiveShadow = true
      l1.add(plank)
    }
    // Pier timber railings & pilings sunk into turquoise water
    for (let i = 0; i < 5; i++) {
      for (const sz of [-1.45, 0.45]) {
        const pile = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 2.4, 8), mats.darkWood)
        pile.position.set(-3.8 - i * 1.35, -0.88, sz)
        l1.add(pile)
      }
    }

    // Hand-carved Nusantara Wooden Sampan rocking in the turquoise pool
    const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.55, 8, 14), mats.teakWood)
    hull.rotation.z = Math.PI / 2
    hull.scale.set(1, 0.52, 0.85)
    hull.castShadow = true
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.65), mats.darkWood)
    bench.position.y = 0.08
    const prow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 8), mats.darkWood)
    prow.rotation.z = -Math.PI / 2.6
    prow.position.set(1.05, 0.16, 0)
    this.boat.add(hull, bench, prow)
    this.boat.position.set(-8.6, -0.78, 2.5)
    this.boat.rotation.y = 0.45
    l1.add(this.boat)

    // Gudang Supri — Realistic Timber & Stone Riverside Cabin with overhanging gable roof
    const gudang = new THREE.Group()
    gudang.position.set(0.4, 0.25, 3.0)
    gudang.rotation.y = -0.28
    const gPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.35, 2.2), mats.andesite)
    gPlinth.position.y = 0.17
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 1.9), mats.teakWood)
    gBody.position.y = 1.15
    gBody.castShadow = true
    gBody.receiveShadow = true
    // Realistic overhanging pitched terracotta roof (2 sloped planes + ridge beam)
    const roofL = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.55), mats.terracotta)
    roofL.position.set(0, 2.28, -0.58)
    roofL.rotation.x = 0.52
    roofL.castShadow = true
    const roofR = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.55), mats.terracotta)
    roofR.position.set(0, 2.28, 0.58)
    roofR.rotation.x = -0.52
    roofR.castShadow = true
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), mats.darkWood)
    crate1.position.set(1.52, 0.24, 0.45)
    crate1.castShadow = true
    gudang.add(gPlinth, gBody, roofL, roofR, crate1)
    l1.add(gudang)
    shoreRoot.add(l1)
    this.layers.push(l1)

    // LAYER 2: Minang-Accented Riverside Gazebo (Saung Lembah Anai) + Bengkel Garo Forge
    const l2 = new THREE.Group()
    const saung = new THREE.Group()
    saung.position.set(-8.0, -0.32, -0.5)
    for (const sx of [-0.9, 0.9]) {
      for (const sz of [-0.9, 0.9]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 2.15, 8), mats.darkWood)
        post.position.set(sx, 1.07, sz)
        post.castShadow = true
        saung.add(post)
      }
    }
    const sDeck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 2.1), mats.teakWood)
    sDeck.position.y = 0.07
    const sRoofL = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 1.45), mats.terracotta)
    sRoofL.position.set(0, 2.38, -0.55)
    sRoofL.rotation.x = 0.5
    sRoofL.castShadow = true
    const sRoofR = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 1.45), mats.terracotta)
    sRoofR.position.set(0, 2.38, 0.55)
    sRoofR.rotation.x = -0.5
    sRoofR.castShadow = true
    saung.add(sDeck, sRoofL, sRoofR)
    l2.add(saung)

    // Bengkel Garo Stone-and-Plaster Forge Workshop
    const bengkel = new THREE.Group()
    bengkel.position.set(2.2, 0.25, -2.6)
    bengkel.rotation.y = -0.35
    const bBase = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.45, 2.2), mats.andesite)
    bBase.position.y = 0.22
    const bWall = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.65, 1.95), mats.plaster)
    bWall.position.y = 1.2
    bWall.castShadow = true
    bWall.receiveShadow = true
    const bRoofL = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.12, 1.58), mats.terracotta)
    bRoofL.position.set(0, 2.34, -0.6)
    bRoofL.rotation.x = 0.5
    bRoofL.castShadow = true
    const bRoofR = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.12, 1.58), mats.terracotta)
    bRoofR.position.set(0, 2.34, 0.6)
    bRoofR.rotation.x = -0.5
    bRoofR.castShadow = true
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.65, 0.45), mats.andesite)
    chimney.position.set(-0.75, 2.35, -0.45)
    const hearth = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.5, 0.14),
      new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 2.2 }),
    )
    hearth.position.set(0, 0.72, 0.98)
    bengkel.add(bBase, bWall, bRoofL, bRoofR, chimney, hearth)
    l2.add(bengkel)
    shoreRoot.add(l2)
    this.layers.push(l2)

    // LAYER 3: Layered Treasure Excavation Site + Lush Botanical Jungle Trees
    const l3 = new THREE.Group()
    const blockMats = [
      new THREE.MeshStandardMaterial({ color: '#b59467', roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: '#785d44', roughness: 0.92 }),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 1.2,
        roughness: 0.2,
      }),
    ]
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 3; x++) {
        for (let z = 0; z < 2; z++) {
          if (y === 1 && x === 1 && z === 0) continue
          const isMineral = y === 0 && x === 1 && z === 0
          const bx = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.54), blockMats[isMineral ? 2 : y])
          bx.position.set(-1.3 + x * 0.56, 0.48 + y * 0.46, -0.4 + z * 0.56)
          bx.castShadow = true
          bx.receiveShadow = true
          l3.add(bx)
        }
      }
    }

    const t1 = createRealisticTree(1.35, 'broad', 0.15)
    t1.position.set(5.2, 0.2, -4.2)
    const t2 = createRealisticTree(1.2, 'broad', -0.2)
    t2.position.set(4.8, 0.2, 4.8)
    l3.add(t1, t2)
    shoreRoot.add(l3)
    this.layers.push(l3)

    // LAYER 4: Warm Heritage Pier Lanterns & Glowing Shoreline Spray Accent
    const l4 = new THREE.Group()
    const pierLamp = createStreetLamp(3.6, true)
    pierLamp.position.set(-3.1, 0.25, 1.45)
    const shoreLamp = createStreetLamp(3.8, true)
    shoreLamp.position.set(3.8, 0.25, 1.8)
    l4.add(pierLamp, shoreLamp)
    shoreRoot.add(l4)
    this.layers.push(l4)
  }

  update(progress: number, time: number) {
    this.layers.forEach((layer, idx) => {
      const lp = layerProgress('worldRoblox', progress, idx)
      applyLayerReveal(layer, lp, 0, 1.2)
    })

    // Advance cascading GLSL waterfall shaders continuously!
    for (const wfMat of this.waterfallMats) {
      wfMat.uniforms.uTime.value = time
    }

    // Churning white splash foam rings at plunge base
    this.splashRings.forEach((ring, i) => {
      const cyc = (time * 0.72 + i / this.splashRings.length) % 1
      ring.scale.setScalar(0.55 + cyc * 2.15)
      const mat = ring.material as THREE.MeshBasicMaterial
      mat.opacity = Math.sin(cyc * Math.PI) * 0.65
    })

    // Rising translucent waterfall mist plumes
    for (let i = 0; i < this.mistPuffs.length; i++) {
      const p = this.mistPuffs[i]
      const cyc = (time * 0.28 + p.offset) % 1
      p.mesh.position.set(
        p.bx + Math.sin(time * 0.8 + i) * 0.75,
        0.7 + cyc * 6.8,
        p.bz + cyc * 3.2,
      )
      p.mesh.scale.setScalar(0.65 + cyc * 1.15)
      const mat = p.mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.sin(cyc * Math.PI) * 0.42
    }

    // Gentle boat bob on turquoise Lembah Anai lagoon
    this.boat.rotation.z = Math.sin(time * 1.6) * 0.055
    this.boat.position.y = -0.78 + Math.sin(time * 2.1) * 0.045
  }
}
