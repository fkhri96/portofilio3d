import * as THREE from 'three'
import { lookAround } from '../engine/lookAround'
import { callOuts } from '../film/buildStages'
import { sunLongitude } from '../film/sun'

/** Globe radius in scene units; one unit is 63.7 km */
const R = 100
/** Mountains are raised this many times so Bukit Barisan still reads from orbit */
const RISE = 5.5
const M = R / 6371000
/** Longitude that faces the camera at the origin of the scene */
const LON0 = 107
const REGION = { west: 94, east: 120, south: -10, north: 4, cols: 624, rows: 336 }

const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils

function onGlobe(lon: number, lat: number, r = R, out = new THREE.Vector3()): THREE.Vector3 {
  const a = degToRad(lon - LON0)
  const b = degToRad(lat)
  return out.set(Math.cos(b) * Math.sin(a) * r, Math.sin(b) * r, Math.cos(b) * Math.cos(a) * r)
}

/** Where the camera looks, how high it flies and how far it hangs back to the south, all in scene units */
interface Leg {
  t: number
  lon: number
  lat: number
  alt: number
  back: number
}
// Out of the cloud over Boyolali by night, up until Java and Sumatra lie below, and down again as the day breaks
const LEGS: Leg[] = [
  { t: 0, lon: 110.62, lat: -7.62, alt: 1.7, back: 1.2 },
  { t: 0.15, lon: 110.45, lat: -7.3, alt: 5.4, back: 5.4 },
  { t: 0.38, lon: 107.6, lat: -3.2, alt: 46, back: 34 },
  { t: 0.58, lon: 107.05, lat: -6.35, alt: 6.4, back: 7 },
  { t: 0.66, lon: 106.4, lat: -5.9, alt: 6.2, back: 6.8 },
  { t: 0.84, lon: 100.75, lat: -0.85, alt: 5.6, back: 6 },
  { t: 1, lon: 100.698, lat: -0.07, alt: 0.75, back: 0.4 },
]

/** Late December */
const SUN_LAT = -23

const STOPS = [
  { name: 'Boyolali', lon: 110.596, lat: -7.532, t: 0.1, side: 1 },
  { name: 'Bekasi', lon: 106.99, lat: -6.24, t: 0.5, side: 1 },
  { name: 'Padang', lon: 100.354, lat: -0.95, t: 0.78, side: -1 },
  { name: 'Kelok 9', lon: 100.698, lat: -0.068, t: 0.84, side: 1 },
] as const

const SURFACE = /* glsl */ `
  uniform sampler2D tWorld, tNusa, tRelief, tWest, tCloud, tNight, tNightWorld; uniform vec3 uSun; uniform float uTime, uCloud, uAlt;
  varying vec3 vPos;
  float inside(vec2 g, vec4 box, float feather) {
    vec2 a = smoothstep(box.xy, box.xy + feather, g) * (1.0 - smoothstep(box.zw - feather, box.zw, g));
    return a.x * a.y;
  }
  float grain(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(grain(i), grain(i + vec2(1, 0)), f.x), mix(grain(i + vec2(0, 1)), grain(i + vec2(1, 1)), f.x), f.y); }
  vec3 lookup(sampler2D t, vec2 uv) { return texture2D(t, uv).rgb; }
  // One lamp somewhere in every cell of a turned grid, 1 on average; px is a picture point measured in cells
  float lamps(vec2 p, float px) {
    p = mat2(0.79, 0.61, -0.61, 0.79) * p;
    vec2 i = floor(p), f = fract(p) - 0.5 - (vec2(grain(i), grain(i + 17.3)) - 0.5) * 0.62;
    float r = max(0.10, px * 0.8), size = grain(i + 5.1);
    float one = exp(-dot(f, f) / (r * r)) * size * size * min(0.95 / (r * r), 26.0);
    return mix(one, 1.0, smoothstep(0.22, 0.5, px));
  }`

const EARTH_VERTEX = 'varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'

const EARTH_FRAGMENT = /* glsl */ `
  ${SURFACE}
  void main() {
    vec3 n = normalize(vPos);
    vec2 g = vec2(degrees(atan(n.x, n.z)) + ${LON0.toFixed(1)}, degrees(asin(clamp(n.y, -1.0, 1.0))));
    vec2 wrapped = vec2(fract((g.x + 180.0) / 360.0), (g.y + 90.0) / 180.0);
    // Longitude jumps at the date line; its gradient must not
    vec2 dx = dFdx(wrapped), dy = dFdy(wrapped);
    dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
    vec3 c = textureGrad(tWorld, wrapped, dx, dy).rgb;
    c = mix(c, lookup(tNusa, (g - vec2(88.0, -16.0)) / vec2(60.0, 30.0)), inside(g, vec4(88.0, -16.0, 148.0, 14.0), 2.5));
    float west = inside(g, vec4(94.0, -10.0, 120.0, 4.0), 0.9);
    vec2 w = (g - vec2(94.0, -10.0)) / vec2(26.0, 14.0);
    c = mix(c, lookup(tWest, w), west);
    float sea = smoothstep(1.12, 1.55, c.b / (max(c.r, c.g) + 0.003));
    // One body of water instead of a chart of its depths
    c = mix(c, mix(vec3(0.006, 0.034, 0.088), c * 0.8, 0.42), sea);
    vec3 east = normalize(vec3(n.z, 0.0, -n.x)), north = cross(n, east);
    vec3 slope = texture2D(tRelief, w).xyz * 2.0 - 1.0;
    vec3 N = normalize(n + (east * slope.x + north * slope.y) * west * 1.75 * (1.0 - sea));
    vec3 V = normalize(cameraPosition - vPos);
    float day = dot(n, uSun);
    float light = max(dot(N, uSun), 0.0);
    float near = 1.0 - smoothstep(3.0, 14.0, uAlt);
    // Nothing in the photograph is finer than a kilometre; soft grain keeps close shots from looking like wax
    c *= 1.0 + near * (soft(g * 95.0) * 0.6 + soft(g * 240.0) * 0.4 - 0.5) * mix(0.42, 0.05, sea);
    c = pow(c, vec3(1.06)) * mix(1.0, 1.18, near);
    // The first light is red and long; a little of the moon stays on the ground until then
    vec3 morning = mix(vec3(1.0, 0.44, 0.18), vec3(1.0), smoothstep(0.0, 0.34, day));
    float dark = 1.0 - smoothstep(-0.12, 0.07, day);
    // Like an eye getting used to it: a low sun is given more than its share
    vec3 lit = c * (0.05 * smoothstep(-0.3, 0.1, day) + 1.85 * pow(light, 0.62) * smoothstep(-0.05, 0.16, day) * morning);
    lit += (c + 0.006) * vec3(0.50, 0.70, 1.0) * dark * (0.05 + 0.30 * pow(max(dot(N, normalize(n + east * 0.8 + north * 0.6)), 0.0), 2.0));
    if (dark > 0.0) {
      // Towns from the satellite's own night picture; near by they break up into single lamps
      vec3 seen = mix(textureGrad(tNightWorld, wrapped, dx, dy).rgb, lookup(tNight, w), west);
      float town = max(seen.r - 0.012, 0.0);
      float px = max(length(dx), length(dy)) * 360.0;
      float single = lamps(g * 130.0, px * 130.0) * 0.55 + lamps(g * 310.0 + 3.7, px * 310.0) * 0.45;
      vec3 glow = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.80, 0.52), smoothstep(0.05, 0.75, town));
      town = pow(town, 1.35);
      lit += glow * town * (0.22 + 0.62 * single) * mix(0.95, 1.1, near) * dark;
    }
    vec3 H = normalize(uSun + V);
    lit += vec3(1.0, 0.93, 0.80) * sea * pow(max(dot(n, H), 0.0), 340.0) * 0.20 * smoothstep(10.0, 60.0, uAlt) * smoothstep(0.0, 0.2, day);
    float shade = textureGrad(tCloud, wrapped + vec2(0.0016, -0.0012), dx, dy).r;
    lit *= 1.0 - 0.38 * shade * uCloud;
    float rim = pow(1.0 - max(dot(n, V), 0.0), 3.4);
    vec3 air = vec3(0.24, 0.47, 0.95) * smoothstep(-0.18, 0.45, day);
    lit = mix(lit, air, clamp(rim * 0.85, 0.0, 0.85));
    float far = 1.0 - exp(-max(0.0, distance(cameraPosition, vPos) - uAlt) * 0.030);
    lit = mix(lit, mix(vec3(0.010, 0.014, 0.026), mix(vec3(0.74, 0.46, 0.34), vec3(0.50, 0.64, 0.82), smoothstep(0.02, 0.34, day)), smoothstep(-0.14, 0.20, day)), far * near * 0.46);
    gl_FragColor = vec4(lit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

/** From orbit down to the relief of Java and Bukit Barisan, along the way from Boyolali by Bekasi to Padang. */
export class RouteMapScene {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  ready = false

  private readonly shared: Record<string, THREE.IUniform>
  private readonly clouds: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>
  private readonly route: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>
  private readonly head: THREE.Sprite
  private readonly curve: THREE.CatmullRomCurve3
  private readonly stars: THREE.Points
  private relief: Int16Array | null = null

  private readonly target = new THREE.Vector3()
  private readonly up = new THREE.Vector3()
  private readonly north = new THREE.Vector3()
  private readonly east = new THREE.Vector3()
  private readonly spot = new THREE.Vector3()
  private shown = 0
  private lastFrame = -1

  constructor(private readonly isMobile: boolean) {
    this.scene.background = new THREE.Color('#01030a')
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 2400)
    this.shared = {
      tWorld: { value: null },
      tNusa: { value: null },
      tWest: { value: null },
      tRelief: { value: null },
      tCloud: { value: null },
      tNight: { value: null },
      tNightWorld: { value: null },
      uSun: { value: onGlobe(sunLongitude(0), SUN_LAT, 1) },
      uTime: { value: 0 },
      uCloud: { value: 1 },
      uAlt: { value: 300 },
    }

    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.055, 96, 64),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uSun: this.shared.uSun },
        vertexShader: 'varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uSun; varying vec3 vPos;
          void main() {
            vec3 V = normalize(cameraPosition - vPos);
            float along = dot(-V, normalize(vPos));
            // Path length through the shell, fading out toward space
            float a = pow(clamp(along * 3.05, 0.0, 1.0), 2.6);
            float high = dot(normalize(vPos), uSun);
            float day = smoothstep(-0.25, 0.5, high);
            // Dawn runs along the edge of the world; the night side keeps a thin line of airglow
            vec3 dawn = vec3(1.0, 0.38, 0.12) * exp(-pow((high + 0.08) * 6.5, 2.0));
            gl_FragColor = vec4(vec3(0.20, 0.45, 1.0) * a * day * 0.9 + dawn * a * a * 0.8 + vec3(0.030, 0.052, 0.070) * a * a * a * (1.0 - day), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.scene.add(glow)

    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.0065, 128, 80),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.shared,
        vertexShader: 'varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform sampler2D tCloud; uniform vec3 uSun; uniform float uCloud; varying vec3 vPos;
          void main() {
            vec3 n = normalize(vPos);
            vec2 g = vec2(fract((degrees(atan(n.x, n.z)) + ${(LON0 + 180).toFixed(1)}) / 360.0), asin(clamp(n.y, -1.0, 1.0)) / 3.14159265 + 0.5);
            vec2 dx = dFdx(g), dy = dFdy(g);
            dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
            float c = textureGrad(tCloud, g, dx, dy).r;
            float day = dot(n, uSun);
            vec3 col = mix(vec3(1.0, 0.52, 0.30), vec3(1.0), smoothstep(0.02, 0.30, day)) * 1.25 * smoothstep(-0.05, 0.55, day);
            col += vec3(0.036, 0.048, 0.074) * (1.0 - smoothstep(-0.15, 0.1, day));
            gl_FragColor = vec4(col, smoothstep(0.16, 1.05, c) * 0.86 * uCloud);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.clouds.renderOrder = 3
    this.scene.add(this.clouds)

    // A real sky has few bright stars and many faint ones
    const count = isMobile ? 700 : 1500
    const at = new Float32Array(count * 3)
    const tone = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      const roll = (k: number) => Math.abs(Math.sin(i * k + k) * 43758.5453) % 1
      const y = 1 - 2 * roll(12.9898)
      const a = roll(78.233) * Math.PI * 2
      const r = Math.sqrt(1 - y * y)
      at.set([Math.cos(a) * r * 1500, y * 1500, Math.sin(a) * r * 1500], i * 3)
      const b = 0.12 + 0.88 * Math.pow(roll(37.719), 9)
      tone.set([b, b * 0.97, b * (0.9 + 0.2 * ((i * 0.33) % 1))], i * 3)
    }
    this.stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setAttribute('color', new THREE.BufferAttribute(tone, 3)),
      new THREE.PointsMaterial({ size: 1.5, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }),
    )
    this.scene.add(this.stars)

    // One line over land and strait, lifted into a shallow arc between the stops
    const points: THREE.Vector3[] = []
    for (let k = 0; k < STOPS.length - 1; k++) {
      const a = STOPS[k]
      const b = STOPS[k + 1]
      const reach = Math.hypot(a.lon - b.lon, a.lat - b.lat)
      for (let i = 0; i < 14; i++) {
        const u = i / 14
        points.push(onGlobe(lerp(a.lon, b.lon, u), lerp(a.lat, b.lat, u), R + 0.12 + Math.sin(u * Math.PI) * reach * 0.1))
      }
    }
    points.push(onGlobe(STOPS[3].lon, STOPS[3].lat, R + 0.12))
    this.curve = new THREE.CatmullRomCurve3(points)
    this.route = new THREE.Mesh(
      new THREE.TubeGeometry(this.curve, 420, 0.022, 6, false),
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: { uDrawn: { value: 0 }, uShow: { value: 1 } },
        vertexShader: 'varying float vAt; void main() { vAt = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uDrawn, uShow; varying float vAt;
          void main() {
            if (vAt > uDrawn) discard;
            gl_FragColor = vec4(mix(vec3(0.62, 0.80, 1.0), vec3(1.0), smoothstep(uDrawn - 0.05, uDrawn, vAt)), 0.95 * uShow);
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.route.renderOrder = 5
    this.scene.add(this.route)
    this.head = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: dotTexture(), color: '#ffffff', transparent: true, depthWrite: false, depthTest: false }),
    )
    this.head.renderOrder = 6
    this.scene.add(this.head)
  }

  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const loader = new THREE.TextureLoader()
    const sheet = async (name: string, srgb: boolean, aniso: number) => {
      const t = await loader.loadAsync(`/textures/bumi/${name}.webp`)
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
      t.anisotropy = aniso
      if (name === 'dunia' || name === 'awan' || name === 'malam-dunia') t.wrapS = THREE.RepeatWrapping
      return t
    }
    const [world, nusa, west, relief, cloud, night, nightWorld, heights] = await Promise.all([
      sheet('dunia', true, 8),
      sheet('nusantara', true, 8),
      sheet('sumatra-jawa', true, 16),
      sheet('relief', false, 8),
      sheet('awan', false, 4),
      sheet('malam-barat', true, 8),
      sheet('malam-dunia', true, 4),
      fetch('/textures/bumi/ketinggian.bin').then((r) => r.arrayBuffer()),
    ])
    this.shared.tWorld.value = world
    this.shared.tNusa.value = nusa
    this.shared.tWest.value = west
    this.shared.tRelief.value = relief
    this.shared.tCloud.value = cloud
    this.shared.tNight.value = night
    this.shared.tNightWorld.value = nightWorld
    this.relief = new Int16Array(heights)

    const material = new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: EARTH_VERTEX, fragmentShader: EARTH_FRAGMENT })
    this.scene.add(new THREE.Mesh(this.globeGeometry(), material), new THREE.Mesh(this.reliefGeometry(), material))
    await renderer.compileAsync(this.scene, this.camera)
    this.ready = true
  }

  /** Metres above the sea, read between the grid points */
  private height(lon: number, lat: number): number {
    if (!this.relief) return 0
    const { west, east, south, north, cols, rows } = REGION
    const x = ((lon - west) / (east - west)) * cols - 0.5
    const y = ((lat - south) / (north - south)) * rows - 0.5
    if (x < 0 || y < 0 || x >= cols - 1 || y >= rows - 1) return 0
    const i = Math.floor(x)
    const j = Math.floor(y)
    const h = this.relief
    return lerp(lerp(h[j * cols + i], h[j * cols + i + 1], x - i), lerp(h[(j + 1) * cols + i], h[(j + 1) * cols + i + 1], x - i), y - j)
  }

  /** Whole Earth, pressed in a little where the relief sheet lies on top */
  private globeGeometry(): THREE.BufferGeometry {
    const g = new THREE.SphereGeometry(R, this.isMobile ? 128 : 220, this.isMobile ? 80 : 140)
    const p = g.attributes.position as THREE.BufferAttribute
    const v = new THREE.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i)
      const lat = (Math.asin(clamp(v.y / R, -1, 1)) * 180) / Math.PI
      const lon = (Math.atan2(v.x, v.z) * 180) / Math.PI + LON0
      if (lon > REGION.west + 1 && lon < REGION.east - 1 && lat > REGION.south + 1 && lat < REGION.north - 1) v.multiplyScalar(0.985)
      p.setXYZ(i, v.x, v.y, v.z)
    }
    return g
  }

  /** Sumatra and Java with their real mountains */
  private reliefGeometry(): THREE.BufferGeometry {
    const { west, east, south, north } = REGION
    const nx = this.isMobile ? 312 : 624
    const ny = this.isMobile ? 168 : 336
    const at = new Float32Array((nx + 1) * (ny + 1) * 3)
    const v = new THREE.Vector3()
    for (let j = 0; j <= ny; j++) {
      const lat = lerp(south, north, j / ny)
      for (let i = 0; i <= nx; i++) {
        const lon = lerp(west, east, i / nx)
        const edge = Math.min(1, Math.min(i, nx - i, j, ny - j) / 6)
        onGlobe(lon, lat, R + 0.004 + this.height(lon, lat) * M * RISE * edge, v)
        at.set([v.x, v.y, v.z], (j * (nx + 1) + i) * 3)
      }
    }
    const index = new Uint32Array(nx * ny * 6)
    let k = 0
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i
        index.set([a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1], k)
        k += 6
      }
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)).setIndex(new THREE.BufferAttribute(index, 1))
  }

  update(mapT: number, time: number, dt: number, pointerX: number, pointerY: number, isPortrait: boolean) {
    const damp = time - this.lastFrame > 0.4 ? 1 : 1 - Math.exp(-dt * 4.5)
    this.lastFrame = time
    this.shown += (clamp(mapT, 0, 1) - this.shown) * damp
    const t = this.shown

    let i = 0
    while (i < LEGS.length - 2 && t > LEGS[i + 1].t) i++
    const a = LEGS[i]
    const b = LEGS[i + 1]
    const raw = clamp((t - a.t) / (b.t - a.t), 0, 1)
    const u = lerp(raw, raw * raw * (3 - 2 * raw), 0.75)
    // Heights span two orders of magnitude, so they are travelled in proportion
    const alt = Math.exp(lerp(Math.log(a.alt), Math.log(b.alt), u))
    const back = lerp(a.back, b.back, u)
    // The globe follows the hand, by as much ground as a pixel covers from up here
    const perPixel = (2 * Math.hypot(alt, back) * Math.tan(degToRad(this.camera.fov) / 2)) / window.innerHeight / R
    const dragged = lookAround.angles(perPixel, { left: 180, right: 180, up: 60, down: 60 })
    const lat = clamp(lerp(a.lat, b.lat, u) + THREE.MathUtils.radToDeg(dragged.tilt), -70, 72)
    const lon = lerp(a.lon, b.lon, u) - THREE.MathUtils.radToDeg(dragged.side) / Math.cos(degToRad(lat))

    const ground = this.height(lon, lat) * M * RISE
    onGlobe(lon, lat, R + ground * 0.6, this.target)
    this.up.copy(this.target).normalize()
    this.east.set(this.up.z, 0, -this.up.x).normalize()
    this.north.crossVectors(this.up, this.east)
    const cam = this.camera
    const sway = Math.min(alt, 12) * 0.05
    cam.position
      .copy(this.target)
      .addScaledVector(this.up, alt)
      .addScaledVector(this.north, -back)
      .addScaledVector(this.east, pointerX * sway + Math.sin(time * 0.07) * sway * 0.6)
      .addScaledVector(this.up, pointerY * sway * 0.4)
    cam.up.copy(this.north).addScaledVector(this.up, 0.5).normalize()
    cam.lookAt(this.target)

    const w = window.innerWidth
    const h = window.innerHeight
    cam.aspect = w / Math.max(1, h)
    cam.fov = isPortrait ? 52 : 38
    cam.near = Math.max(0.05, alt * 0.05)
    cam.far = alt > 40 ? 2400 : 900
    if (isPortrait) cam.setViewOffset(w, h, 0, h * 0.14, w, h)
    else cam.setViewOffset(w, h, -w * 0.15, 0, w, h)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()

    onGlobe(sunLongitude(t), SUN_LAT, 1, this.shared.uSun.value as THREE.Vector3)
    this.shared.uTime.value = time
    this.shared.uAlt.value = alt
    this.shared.uCloud.value = smoothstep(alt, 9, 70) * 0.85
    this.clouds.visible = alt > 9
    ;(this.stars.material as THREE.PointsMaterial).opacity = smoothstep(alt, 12, 60)

    const drawn = clamp((t - 0.26) / (0.84 - 0.26), 0, 1)
    const show = 1 - smoothstep(t, 0.86, 0.93)
    this.route.material.uniforms.uShow.value = show
    this.route.visible = t > 0.25 && show > 0
    this.route.material.uniforms.uDrawn.value = drawn
    this.curve.getPointAt(drawn, this.head.position)
    this.head.visible = t > 0.25 && drawn < 1
    this.head.scale.setScalar(cam.position.distanceTo(this.head.position) * 0.03)

    callOuts.list = STOPS.map((s) => {
      onGlobe(s.lon, s.lat, R + this.height(s.lon, s.lat) * M * RISE + 0.03, this.spot).project(cam)
      const inside = this.spot.z < 1 && Math.abs(this.spot.x) < 0.95 && Math.abs(this.spot.y) < 0.86
      const seen = smoothstep(t, s.t - 0.03, s.t) * (1 - smoothstep(t, 0.93, 0.97))
      return { text: s.name, side: s.side, x: (this.spot.x * 0.5 + 0.5) * w, y: (0.5 - this.spot.y * 0.5) * h, opacity: inside ? seen : 0 }
    })
    callOuts.stamp++
  }
}

function dotTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const c = cv.getContext('2d')!
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.28, 'rgba(255,255,255,1)')
  g.addColorStop(0.36, 'rgba(150,195,255,0.45)')
  g.addColorStop(1, 'rgba(120,170,255,0)')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(cv)
}
