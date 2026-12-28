import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { RealisticWater } from '../fx/Water'
import {
  createMossyBoulder,
  createRealisticTree,
  createTropicalFern,
} from '../world/Foliage'
import { applyPhotoGround } from '../world/PhotoAssets'
import { plantTrees, setWindTime, type TreePlacement } from '../world/PhotoTrees'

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
  const b = 1 - Math.abs(vnoise(x * 2.1 + 3.7, y * 2.1 - 1.9) * 2 - 1)
  return a * a * 0.65 + b * b * 0.35
}
function clamp(v: number, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v))
}
function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0))
  return t * t * (3 - 2 * t)
}

/** Silky vertical waterfall curtain shader faithful to Photos 1 & 2 (straight plunging translucent white threads!) */
const SILK_FALLS_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float drop = 1.0 - uv.y;
    // Gentle natural parabolic arch right at top lip, then clean vertical plunge!
    p.z += (1.0 - exp(-drop * 4.5)) * 1.15;
    p.x += sin(uv.y * 14.0 + uv.x * 6.0) * 0.04 * drop;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`

const SILK_FALLS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSpeed;
  uniform float uOpen;
  varying vec2 vUv;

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
    // Silky fine vertical strands like a real long-exposure jungle waterfall (Photos 1 & 2!)
    vec2 uvSilk = vec2(vUv.x * 16.0, vUv.y * 2.4 + uTime * uSpeed);
    vec2 uvFine = vec2(vUv.x * 34.0, vUv.y * 5.2 + uTime * uSpeed * 1.45);
    float s1 = fbm(uvSilk);
    float s2 = fbm(uvFine + vec2(s1 * 0.25, 0.0));
    float strands = s1 * 0.58 + s2 * 0.42;

    float edgeX = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float topLip = smoothstep(1.0, 0.92, vUv.y);
    float botSplash = smoothstep(0.0, 0.08, vUv.y);

    float foam = smoothstep(0.28, 0.78, strands + (1.0 - vUv.y) * 0.16);
    float lipWhite = smoothstep(0.86, 0.98, vUv.y) * 0.65;
    float splashWhite = smoothstep(0.18, 0.02, vUv.y) * 0.88;
    float totalWhite = clamp(foam + lipWhite + splashWhite, 0.0, 1.0);

    vec3 mistSilver = vec3(0.76, 0.88, 0.92);
    vec3 pureSilk = vec3(0.97, 0.99, 1.0);
    vec3 col = mix(mistSilver, pureSilk, totalWhite);

    // Subtle veil thinning right as the camera dives through the waterfall into the secret cave!
    float alpha = edgeX * (0.34 + totalWhite * 0.58) * (0.4 + 0.6 * topLip) * (0.4 + 0.6 * botSplash);
    alpha *= (1.0 - uOpen * 0.55);
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.93));
  }
`

/**
 * Enclosed 360° Sumatran Rainforest Waterfall Grotto heightfield (Photos 1 & 2):
 * Deep natural emerald plunge pool completely wrapped by towering wet grey basalt rock cliffs
 * and dense Bukit Barisan rainforest slopes — ZERO floating planes, ZERO cut-off edges!
 */
function grottoHeight(x: number, z: number): number {
  // Deep circular emerald plunge pool centered at (0, 14)
  const rPool = Math.hypot(x / 11.5, (z - 14.5) / 11.0)
  const poolCarve = 1 - smoothstep(0.55, 1.25, rPool)

  // Towering amphitheater rock canyon enclosing rear (z < 5) and both left/right walls (|x| > 9)
  const rearWall = smoothstep(7.5, -2.5, z) * 23.5
  const sideWall = smoothstep(7.5, 22.0, Math.abs(x)) * 21.0
  const backMountain = smoothstep(0, -45, z) * 34.0

  // Stratified jagged basalt outcrops & rock ledges
  const strata = Math.sin((rearWall + sideWall) * 0.65 + fbm(x * 0.14, z * 0.14, 2) * 2.5) * 1.15
  const crags = (ridge(x * 0.12, z * 0.12) - 0.35) * 3.8 + (fbm(x * 0.08, z * 0.08, 3) - 0.45) * 2.4

  let h = Math.max(rearWall, sideWall) + backMountain + strata + crags

  // Carve the calm sunken pool floor (-2.6m) & clear viewing cove at front (z > 24)
  h = THREE.MathUtils.lerp(h, -2.6, poolCarve)
  if (z > 20 && Math.abs(x) < 10) {
    const frontOpen = smoothstep(20, 30, z) * (1 - smoothstep(6, 12, Math.abs(x)))
    h = THREE.MathUtils.lerp(h, Math.min(h, -1.2), frontOpen)
  }

  return h
}

/**
 * Photorealistic Padang Rainforest Waterfall Grotto (Photos 1 & 2) -> Dive Through Waterfall into Skill Cave!
 * Features:
 * - 360° solid enclosed jagged wet basalt cliff amphitheater (ZERO floating parts!)
 * - 4 silky vertical plunging waterfall curtains with fine mist spray & calm emerald-jade plunge pool
 * - Prominent mossy foreground boulder on the left bank (Photo 1) & craggy mossy cliff ledges on right (Photo 2)
 * - Overhanging sunlit rainforest canopy branches framing the top & sides of the view
 * - Secret illuminated cave mouth tucked right behind the silky waterfall curtain!
 */
export class SumatraMountainScene {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly water: RealisticWater

  private readonly waterfallMats: THREE.ShaderMaterial[] = []
  private readonly splashRings: THREE.Mesh[] = []
  private readonly sprayPuffs: { mesh: THREE.Mesh; offset: number; bx: number; bz: number }[] = []
  private readonly cavePortalLight: THREE.PointLight

  private readonly curPos = new THREE.Vector3(0.5, 2.8, 25.5)
  private readonly curLook = new THREE.Vector3(0, 7.2, 1.5)
  private readonly targetPos = new THREE.Vector3()
  private readonly targetLook = new THREE.Vector3()
  private initialized = false

  constructor(isMobile: boolean) {
    this.scene.background = new THREE.Color('#274738')
    this.scene.fog = new THREE.FogExp2('#2e4c42', 0.014)
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.2, 220)

    const mats = getMaterials()

    // Soft dappled jungle canopy lighting (cool emerald ambient + warm sunlight shaft filtering down onto waterfall!)
    const hemi = new THREE.HemisphereLight('#a8dcb8', '#15251c', 1.15)
    this.scene.add(hemi)

    const sun = new THREE.DirectionalLight('#fff6df', 2.45)
    sun.position.set(16, 42, 28)
    sun.castShadow = true
    sun.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048)
    sun.shadow.camera.near = 6
    sun.shadow.camera.far = 110
    const d = 32
    sun.shadow.camera.left = -d
    sun.shadow.camera.right = d
    sun.shadow.camera.top = d
    sun.shadow.camera.bottom = -d
    sun.shadow.bias = -0.0005
    this.scene.add(sun)

    // Subtle cool cyan glow peeking out from the secret Tech Stack cave behind the waterfall curtain!
    this.cavePortalLight = new THREE.PointLight('#93c5fd', 4.5, 16, 1.5)
    this.cavePortalLight.position.set(0, 2.4, 2.2)
    this.scene.add(this.cavePortalLight)

    // === 1. 360° SOLID ENCLOSED WET BASALT & MOSSY RAINFOREST GROTTO TERRAIN ===
    const segs = isMobile ? 84 : 132
    const geo = new THREE.PlaneGeometry(110, 110, segs, segs)
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, 0, -6)

    const pos = geo.attributes.position
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, grottoHeight(pos.getX(i), pos.getZ(i)))
    }
    geo.computeVertexNormals()
    const norm = geo.attributes.normal

    const cWetRock = new THREE.Color('#272b30')
    const cGreyBasalt = new THREE.Color('#5a5d62')
    const cMossDark = new THREE.Color('#234922')
    const cMossBright = new THREE.Color('#578a34')
    const cPoolBed = new THREE.Color('#1a3833')
    const tmp = new THREE.Color()

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i)
      const y = pos.getY(i)
      const z = pos.getZ(i)
      const ny = norm.getY(i)
      const slope = 1 - ny
      const n = fbm(x * 0.14, z * 0.14, 3)

      // Stratified wet grey basalt on sheer vertical cliff faces (Photo 2!), rich emerald moss on ledges & tops (Photo 1!)
      tmp.copy(cGreyBasalt).lerp(cWetRock, smoothstep(0.35, 0.85, slope) * 0.72 + (1 - n) * 0.28)
      const mossMask = smoothstep(0.65, 0.2, slope) * (0.45 + n * 0.55)
      tmp.lerp(cMossDark, mossMask * 0.85)
      if (y > 2.5 && mossMask > 0.35) {
        tmp.lerp(cMossBright, (mossMask - 0.35) * 0.8)
      }
      // Wet glistening dark rock immediately behind waterfall
      const behindFalls = Math.exp(-(x * x) / 28) * smoothstep(-4, 4, z) * (1 - smoothstep(6, 12, z))
      tmp.lerp(cWetRock, behindFalls * 0.85)
      if (y < 0.3) tmp.lerp(cPoolBed, smoothstep(0.3, -1.0, y))

      colors[i * 3] = tmp.r
      colors[i * 3 + 1] = tmp.g
      colors[i * 3 + 2] = tmp.b
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const cliffMat = applyPhotoGround(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, metalness: 0.02 }),
      { flat: 'forrest_ground_01', steep: 'rock_wall_08', flatSize: 3, steepSize: 6.5, relief: 1.2 },
    )
    const terrainMesh = new THREE.Mesh(geo, cliffMat)
    terrainMesh.receiveShadow = true
    terrainMesh.castShadow = true
    this.scene.add(terrainMesh)

    // Extra sculpted jagged basalt cliff buttresses flanking left & right of the waterfall (exact Photo 2 rock mass!)
    const rockClusters: [number, number, number, number, number, number][] = [
      [-6.8, 7.5, 2.2, 3.8, 10.5, 4.2],
      [6.8, 7.2, 2.4, 3.9, 10.0, 4.4],
      [-9.2, 4.5, 6.8, 4.2, 7.2, 4.8],
      [9.4, 4.8, 7.2, 4.4, 7.6, 5.2],
      [-4.8, 15.8, 1.2, 3.6, 4.2, 3.4],
      [4.8, 15.8, 1.2, 3.6, 4.2, 3.4],
    ]
    const buttressMat = applyPhotoGround(
      new THREE.MeshStandardMaterial({ color: '#6d7267', roughness: 0.6, metalness: 0.02 }),
      { flat: 'mossy_rock', steep: 'rock_wall_08', flatSize: 2.6, steepSize: 5.5, relief: 1.2 },
    )
    rockClusters.forEach(([rx, ry, rz, sx, sy, sz], idx) => {
      const m = createMossyBoulder(1.0, idx * 3.1 + 2, buttressMat)
      m.position.set(rx, ry, rz)
      m.scale.set(sx, sy, sz)
      this.scene.add(m)
    })

    // Dark recessed secret cave mouth behind the waterfall curtain (where camera dives into Skill Cave!)
    const caveArchBack = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 24, 0, Math.PI),
      new THREE.MeshBasicMaterial({ color: '#050811' }),
    )
    caveArchBack.position.set(0, 0.2, 2.6)
    this.scene.add(caveArchBack)
    const caveArchGlow = new THREE.Mesh(
      new THREE.TorusGeometry(3.0, 0.08, 8, 28, Math.PI),
      new THREE.MeshBasicMaterial({ color: '#d8eeff' }),
    )
    caveArchGlow.position.set(0, 0.2, 2.75)
    this.scene.add(caveArchGlow)

    // === 2. CALM CRYSTAL EMERALD-JADE PLUNGE POOL (Photo 1!) ===
    this.water = new RealisticWater({
      width: 36,
      depth: 40,
      rippleNormal: mats.waterRipple,
      deepColor: new THREE.Color('#0c3832'),
      shallowColor: new THREE.Color('#2d7e6f'),
    })
    this.water.mesh.position.set(0, 0.0, 17.5)
    this.scene.add(this.water.mesh)

    // === 3. FOUR SILKY VERTICAL WHITE WATERFALL CURTAINS (Photos 1 & 2!) ===
    const strands: [number, number, number, number, number, number][] = [
      // [x, yCenter, z, width, height, speed]
      [-1.55, 8.6, 3.55, 2.2, 17.4, 1.65],
      [0.1, 8.8, 3.45, 2.55, 17.8, 1.52],
      [1.8, 8.5, 3.6, 1.95, 17.2, 1.72],
      [-3.1, 8.2, 3.75, 0.95, 16.5, 1.42],
    ]
    for (const [sx, sy, sz, sw, sh, spd] of strands) {
      const wfMat = new THREE.ShaderMaterial({
        vertexShader: SILK_FALLS_VERT,
        fragmentShader: SILK_FALLS_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: spd },
          uOpen: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
      this.waterfallMats.push(wfMat)
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh, 12, 26), wfMat)
      ribbon.position.set(sx, sy, sz)
      this.scene.add(ribbon)
    }

    // Soft white plunge foam rings & rising mist spray at the waterfall base
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1 + i * 0.45, 2.8 + i * 0.55, 32),
        new THREE.MeshBasicMaterial({
          color: '#eefcff',
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.set(0, 0.05 + i * 0.015, 4.9)
      this.splashRings.push(ring)
      this.scene.add(ring)
    }

    for (let i = 0; i < 14; i++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mats.mistPuff,
        color: '#f2fcff',
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      })
      const sz = 3.6 + (i % 4) * 1.25
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * 0.85), mMat)
      const bx = ((i % 5) - 2) * 1.45
      const bz = 4.6 + (i % 3) * 0.9
      puff.position.set(bx, 1.0, bz)
      this.sprayPuffs.push({ mesh: puff, offset: i / 14, bx, bz })
      this.scene.add(puff)
    }

    // === 4. ICONIC FOREGROUND MOSSY BOULDER ON LEFT BANK (Photo 1!) + RIGHT ROCKY LEDGE (Photo 2!) ===
    const heroBoulder = createMossyBoulder(2.4, 9.4)
    heroBoulder.scale.set(1.45, 0.92, 1.2)
    heroBoulder.position.set(-5.6, 0.45, 11.2)
    this.scene.add(heroBoulder)

    const rightRocks: [number, number, number, number][] = [
      [6.2, 0.5, 10.5, 1.75],
      [7.8, 1.1, 14.2, 2.1],
      [-7.4, 0.8, 15.6, 1.65],
      [4.8, -0.05, 8.2, 1.05],
    ]
    rightRocks.forEach(([bx, by, bz, r], idx) => {
      const b = createMossyBoulder(r, idx * 2.7 + 4)
      b.position.set(bx, by, bz)
      this.scene.add(b)
    })

    // === 5. LUSH OVERHANGING RAINFOREST CANOPY TREES & FERNS FRAMING THE GROTTO (Photo 1!) ===
    const canopySpecs: [number, number, number, number][] = [
      // Cliff-top dense jungle canopy crowning the waterfall lip
      [-5.5, 16.5, 1.5, 1.75],
      [0.2, 17.5, 0.5, 1.85],
      [5.8, 16.8, 1.6, 1.8],
      [-10.2, 14.2, 4.8, 1.9],
      [10.5, 14.5, 5.2, 1.9],
      // Left & right mid-canyon jungle foliage framing the waterfall sides tightly
      [-11.8, 6.2, 11.2, 1.85],
      [11.6, 6.5, 11.5, 1.85],
      [-10.6, 3.2, 17.5, 1.7],
      [10.4, 3.4, 17.8, 1.7],
      // Foreground overhanging framing branches at top-left & top-right (just like Photo 1!)
      [-5.2, 6.6, 19.2, 1.45],
      [5.8, 7.2, 19.8, 1.4],
    ]
    canopySpecs.forEach(([tx, ty, tz, s], idx) => {
      const tr = createRealisticTree(s, 'broad', ((idx % 3) - 1) * 0.22)
      tr.position.set(tx, ty, tz)
      tr.rotation.y = idx * 1.1
      this.scene.add(tr)
    })

    // Lush ferns clinging to the wet rocky grotto walls
    const fernSpots: [number, number, number, number][] = [
      [-5.2, 4.2, 6.5, 1.35],
      [5.4, 4.8, 6.8, 1.35],
      [-6.8, 9.2, 4.8, 1.5],
      [6.6, 9.8, 5.0, 1.45],
      [-4.2, 1.3, 12.2, 1.2],
      [6.0, 1.4, 12.6, 1.25],
    ]
    for (const [fx, fy, fz, s] of fernSpots) {
      const f = createTropicalFern(s)
      f.position.set(fx, fy, fz)
      this.scene.add(f)
    }

    // Undergrowth on every ledge that is flat enough to hold soil
    const shrubs: TreePlacement[] = []
    const jungle: TreePlacement[] = []
    for (let i = 0; i < (isMobile ? 260 : 700); i++) {
      const x = (hash2(i, 3.1) - 0.5) * 46
      const z = -9 + hash2(i, 7.7) * 36
      const y = grottoHeight(x, z)
      const slope = Math.abs(grottoHeight(x + 0.6, z) - y) + Math.abs(grottoHeight(x, z + 0.6) - y)
      if (y < 0.6 || slope > 1.5 || (Math.abs(x) < 4.4 && z > -3)) continue
      if (y > 9 && hash2(i, 1.9) > 0.72) jungle.push([x, y - 0.3, z, hash2(i, 5.3) * 6.28, 0.6 + hash2(i, 2.2) * 0.5])
      else shrubs.push([x, y - 0.12, z, hash2(i, 5.3) * 6.28, 0.55 + hash2(i, 2.2) * 0.75])
    }
    void plantTrees({ Semak: shrubs, PohonSedang: jungle }, { cell: 24, seed: 19, shadows: true }).then((g) =>
      this.scene.add(g),
    )

    // Hanging jungle liana vines drooping vertically down the wet cliff sides (Photo 2!)
    const vineMat = new THREE.MeshStandardMaterial({ color: '#294025', roughness: 0.9 })
    for (let i = 0; i < 8; i++) {
      const vx = (i < 4 ? -4.8 - i * 0.9 : 4.6 + (i - 4) * 0.95)
      const len = 8.5 + (i % 3) * 3.5
      const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, len, 5), vineMat)
      vine.position.set(vx, 17.2 - len / 2, 3.6 + (i % 2) * 0.6)
      this.scene.add(vine)
    }
  }

  /**
   * Smoothly glides across the calm emerald plunge pool looking at the silky Padang waterfall,
   * then dives straight through the waterfall curtain (`t = 0.68 -> 1.00`) into the Skill Cave!
   */
  update(
    localT: number,
    time: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    isPortrait: boolean,
  ) {
    const t = clamp(localT)
    const dive = smoothstep(0.64, 1.0, t)

    // Phase 1 (0..0.64): Scenic slow glide across the crystal emerald plunge pool admiring the full grotto
    // Phase 2 (0.64..1.00): Glide forward right into & through the waterfall curtain into the secret cave!
    const p0 = new THREE.Vector3(-1.4, 2.5, 25.2)
    const p1 = new THREE.Vector3(1.2, 2.8, 19.4)
    const pDive = new THREE.Vector3(0.0, 2.15, 3.4)

    const l0 = new THREE.Vector3(0.0, 7.6, 3.5)
    const l1 = new THREE.Vector3(0.0, 6.2, 3.5)
    const lDive = new THREE.Vector3(0.0, 2.0, -4.0)

    if (t < 0.64) {
      const k = smoothstep(0, 0.64, t)
      this.targetPos.lerpVectors(p0, p1, k)
      this.targetLook.lerpVectors(l0, l1, k)
    } else {
      this.targetPos.lerpVectors(p1, pDive, dive)
      this.targetLook.lerpVectors(l1, lDive, dive)
    }

    const pScale = (1 - dive) * 0.45
    this.targetPos.x += pointerX * pScale
    this.targetPos.y += pointerY * pScale * 0.5

    if (!this.initialized) {
      this.curPos.copy(this.targetPos)
      this.curLook.copy(this.targetLook)
      this.initialized = true
    } else {
      const damp = 1 - Math.exp(-dt * 5.2)
      this.curPos.lerp(this.targetPos, damp)
      this.curLook.lerp(this.targetLook, damp)
    }

    this.camera.position.copy(this.curPos)
    this.camera.lookAt(this.curLook)

    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.aspect = w / Math.max(1, h)
    this.camera.fov = isPortrait ? 54 : 45
    if (isPortrait) {
      this.camera.setViewOffset(w, h, 0, h * 0.14 * (1 - dive), w, h)
    } else {
      // Frame waterfall on right during showcase, center smoothly as we dive through the waterfall!
      this.camera.setViewOffset(w, h, -w * 0.13 * (1 - dive), 0, w, h)
    }
    this.camera.updateProjectionMatrix()

    setWindTime(time)

    // Animate waterfall curtains, thinning slightly as camera passes through the mist into the cave
    for (const m of this.waterfallMats) {
      m.uniforms.uTime.value = time
      m.uniforms.uOpen.value = dive
    }
    this.cavePortalLight.intensity = 3.5 + dive * 14

    this.splashRings.forEach((ring, i) => {
      const cyc = (time * 0.72 + i / this.splashRings.length) % 1
      ring.scale.setScalar(0.55 + cyc * 2.1)
      const mat = ring.material as THREE.MeshBasicMaterial
      mat.opacity = Math.sin(cyc * Math.PI) * 0.62
    })

    for (let i = 0; i < this.sprayPuffs.length; i++) {
      const p = this.sprayPuffs[i]
      const cyc = (time * 0.28 + p.offset) % 1
      p.mesh.position.set(p.bx + Math.sin(time * 0.8 + i) * 0.6, 0.4 + cyc * 4.6, p.bz + cyc * 2.4)
      p.mesh.lookAt(this.camera.position)
      p.mesh.scale.setScalar(0.65 + cyc * 1.15)
      const mat = p.mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.sin(cyc * Math.PI) * 0.36
    }

    this.water.syncSky(
      time,
      new THREE.Vector3(0.35, 0.78, 0.5).normalize(),
      new THREE.Color('#fff7e2'),
      new THREE.Color('#275440'),
      new THREE.Color('#8bc4a8'),
      new THREE.Color('#2e4c42'),
      0.014,
    )
  }
}
