import * as THREE from 'three'
import { aerialHaze, photoTexture } from '../world/PhotoAssets'

interface SkyStop {
  p: number
  zenith: THREE.Color
  horizon: THREE.Color
  bottom: THREE.Color
  sunColor: THREE.Color
  sunDir: THREE.Vector3
  hemiSky: THREE.Color
  hemiGround: THREE.Color
  sunIntensity: number
  hemiIntensity: number
  fogColor: THREE.Color
  fogDensity: number
  cloudTint: THREE.Color
  starOpacity: number
  mistStrength: number
}

/** Photographed surfaces are darker than the old painted ones, so daylight is lifted to match. */
const SUN_GAIN = 1.45
const SKY_GAIN = 1.35

const STOPS: SkyStop[] = [
  // 0.00 — Subuh / Fajar di New Selo, Lereng Merapi–Merbabu
  {
    p: 0.0,
    zenith: new THREE.Color('#18294a'),
    horizon: new THREE.Color('#ebb088'),
    bottom: new THREE.Color('#394964'),
    sunColor: new THREE.Color('#ffc48a'),
    sunDir: new THREE.Vector3(0.42, 0.14, -0.89).normalize(),
    hemiSky: new THREE.Color('#97b8e6'),
    hemiGround: new THREE.Color('#3b3a36'),
    sunIntensity: 1.8,
    hemiIntensity: 0.9,
    fogColor: new THREE.Color('#c4a9a2'),
    fogDensity: 0.0022,
    cloudTint: new THREE.Color('#ffd9bc'),
    starOpacity: 0.22,
    mistStrength: 0.92,
  },
  // 0.22 — Pagi Cerah di Simpang Lima Boyolali
  {
    p: 0.22,
    zenith: new THREE.Color('#2163ab'),
    horizon: new THREE.Color('#c4e3f6'),
    bottom: new THREE.Color('#86adca'),
    sunColor: new THREE.Color('#fff5e0'),
    sunDir: new THREE.Vector3(0.62, 0.56, 0.55).normalize(),
    hemiSky: new THREE.Color('#c4e6ff'),
    hemiGround: new THREE.Color('#4c5f4c'),
    sunIntensity: 2.6,
    hemiIntensity: 1.08,
    fogColor: new THREE.Color('#bdddf0'),
    fogDensity: 0.0018,
    cloudTint: new THREE.Color('#ffffff'),
    starOpacity: 0.0,
    mistStrength: 0.52,
  },
  // 0.42 — Pagi Terang di Terasering Cepogo
  {
    p: 0.42,
    zenith: new THREE.Color('#1b6ec2'),
    horizon: new THREE.Color('#d2eef9'),
    bottom: new THREE.Color('#82b8d6'),
    sunColor: new THREE.Color('#fffbe8'),
    sunDir: new THREE.Vector3(0.5, 0.62, 0.6).normalize(),
    hemiSky: new THREE.Color('#d6f1ff'),
    hemiGround: new THREE.Color('#4d6b47'),
    sunIntensity: 2.75,
    hemiIntensity: 1.15,
    fogColor: new THREE.Color('#c6e4f2'),
    fogDensity: 0.0016,
    cloudTint: new THREE.Color('#ffffff'),
    starOpacity: 0.0,
    mistStrength: 0.45,
  },
  // 0.60 — Siang Hangat di Waduk Cengklik Boyolali
  {
    p: 0.6,
    zenith: new THREE.Color('#236ab8'),
    horizon: new THREE.Color('#e0edf4'),
    bottom: new THREE.Color('#7fa8c4'),
    sunColor: new THREE.Color('#fff4d4'),
    sunDir: new THREE.Vector3(-0.42, 0.55, 0.72).normalize(),
    hemiSky: new THREE.Color('#d2ebff'),
    hemiGround: new THREE.Color('#4d6452'),
    sunIntensity: 2.65,
    hemiIntensity: 1.1,
    fogColor: new THREE.Color('#cadde8'),
    fogDensity: 0.0017,
    cloudTint: new THREE.Color('#fff9ed'),
    starOpacity: 0.0,
    mistStrength: 0.42,
  },
  // 0.76 — Sore Emas di Koridor Boyolali (Stack)
  {
    p: 0.76,
    zenith: new THREE.Color('#2a4e88'),
    horizon: new THREE.Color('#f7bc7e'),
    bottom: new THREE.Color('#64637a'),
    sunColor: new THREE.Color('#ffc57a'),
    sunDir: new THREE.Vector3(-0.46, 0.28, -0.84).normalize(),
    hemiSky: new THREE.Color('#ffdab0'),
    hemiGround: new THREE.Color('#493f44'),
    sunIntensity: 2.35,
    hemiIntensity: 0.92,
    fogColor: new THREE.Color('#dfb08b'),
    fogDensity: 0.0021,
    cloudTint: new THREE.Color('#ffcca0'),
    starOpacity: 0.0,
    mistStrength: 0.65,
  },
  // 0.88 — Pagi-Siang Cerah di Pelataran Jam Gadang & Gardu Pandang Merapi Boyolali
  {
    p: 0.88,
    zenith: new THREE.Color('#1964b8'),
    horizon: new THREE.Color('#cde8f9'),
    bottom: new THREE.Color('#7ca8ca'),
    sunColor: new THREE.Color('#fff5dd'),
    sunDir: new THREE.Vector3(0.48, 0.52, 0.71).normalize(),
    hemiSky: new THREE.Color('#cce9ff'),
    hemiGround: new THREE.Color('#4a5f46'),
    sunIntensity: 2.75,
    hemiIntensity: 1.15,
    fogColor: new THREE.Color('#c6e2f4'),
    fogDensity: 0.0015,
    cloudTint: new THREE.Color('#ffffff'),
    starOpacity: 0.0,
    mistStrength: 0.35,
  },
  // 1.00 — Sore keemasan, masih di pelataran Jam Gadang
  {
    p: 1.0,
    zenith: new THREE.Color('#2b5c9c'),
    horizon: new THREE.Color('#f2cfa2'),
    bottom: new THREE.Color('#7d7f8c'),
    sunColor: new THREE.Color('#ffd7a0'),
    sunDir: new THREE.Vector3(0.62, 0.36, 0.7).normalize(),
    hemiSky: new THREE.Color('#cfdcf2'),
    hemiGround: new THREE.Color('#5a5144'),
    sunIntensity: 2.6,
    hemiIntensity: 1.0,
    fogColor: new THREE.Color('#e2cdb2'),
    fogDensity: 0.0017,
    cloudTint: new THREE.Color('#ffe2c0'),
    starOpacity: 0.0,
    mistStrength: 0.4,
  },
]

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`

const SKY_FRAG = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uBottom;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uCloudTint;
  uniform float uTime;
  uniform sampler2D uPhoto;
  uniform float uPhotoMix;
  varying vec3 vDir;

  float hash(vec2 p) {
    p = fract(p * vec2(234.34, 435.35));
    p += dot(p, p + 34.23);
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
    mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = m * p;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float y = dir.y;
    vec3 col = y >= 0.0
      ? mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.55))
      : mix(uHorizon, uBottom, pow(clamp(-y, 0.0, 1.0), 0.45));

    // Atmospheric Rayleigh/Mie sun scattering
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float mie = pow(sunDot, 8.0) * 0.36 + pow(sunDot, 96.0) * 0.65;
    float disc = smoothstep(0.9988, 0.9995, sunDot) * 1.4;
    col += uSunColor * (mie + disc);

    // Realistic layered procedural clouds projected onto the sky dome
    if (y > 0.02) {
      vec2 cloudUv = dir.xz / (y + 0.22) * 0.85 + vec2(uTime * 0.006, -uTime * 0.004);
      float c1 = fbm(cloudUv);
      float c2 = fbm(cloudUv * 2.1 + vec2(3.4, -1.9) + c1 * 0.55);
      float density = smoothstep(0.46, 0.8, c1 * 0.62 + c2 * 0.48);
      float horizonFade = smoothstep(0.02, 0.22, y) * (1.0 - smoothstep(0.65, 0.98, y) * 0.35);
      float silverLining = pow(sunDot, 6.0) * 0.48;
      vec3 cloudCol = mix(uCloudTint * 0.78, uCloudTint + uSunColor * silverLining, clamp(c2, 0.0, 1.0));
      col = mix(col, cloudCol, density * horizonFade * 0.72);
    }

    // Photographed clouds, turned so the sun in the photo sits at uSunDir and tinted by the current mood
    if (y > -0.02 && uPhotoMix > 0.0) {
      float az = atan(dir.z, dir.x) - atan(uSunDir.z, uSunDir.x);
      float pv = acos(clamp(y, -1.0, 1.0)) / 3.14159265;
      vec3 ph = texture2D(uPhoto, vec2(fract(az / 6.2831853 + 0.595), min(pv / 0.5176, 0.985))).rgb;
      vec3 tint = mix(vec3(1.0), uCloudTint, 0.75);
      col = mix(col, ph * 1.4 * tint, uPhotoMix * smoothstep(-0.02, 0.10, y));
    }

    // Horizon mist band
    float haze = exp(-abs(y) * 11.0) * 0.22;
    col = mix(col, uHorizon, haze);

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

interface Bird {
  group: THREE.Group
  leftWing: THREE.Mesh
  rightWing: THREE.Mesh
  center: THREE.Vector3
  radius: number
  speed: number
  phase: number
  altitude: number
}

export class SkyEnvironment {
  readonly dome: THREE.Mesh
  readonly sun: THREE.DirectionalLight
  readonly hemi: THREE.HemisphereLight
  readonly fillLight: THREE.DirectionalLight
  readonly fog: THREE.FogExp2
  readonly stars: THREE.Points
  readonly birdsGroup = new THREE.Group()

  readonly currentZenith = STOPS[0].zenith.clone()
  readonly currentHorizon = STOPS[0].horizon.clone()
  readonly currentSunDir = STOPS[0].sunDir.clone()
  readonly currentSunCol = STOPS[0].sunColor.clone()
  currentMistStrength = STOPS[0].mistStrength

  private readonly uniforms: {
    uZenith: { value: THREE.Color }
    uHorizon: { value: THREE.Color }
    uBottom: { value: THREE.Color }
    uSunColor: { value: THREE.Color }
    uSunDir: { value: THREE.Vector3 }
    uCloudTint: { value: THREE.Color }
    uTime: { value: number }
    uPhoto: { value: THREE.Texture }
    uPhotoMix: { value: number }
  }
  private readonly starMat: THREE.PointsMaterial
  private readonly birds: Bird[] = []
  private readonly tmpDir = new THREE.Vector3()

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, isMobile: boolean) {
    const cloudPhoto = photoTexture('/textures/pbr/langit_cerah.webp', true, true, 1)
    cloudPhoto.generateMipmaps = false
    cloudPhoto.minFilter = THREE.LinearFilter
    this.uniforms = {
      uZenith: { value: STOPS[0].zenith.clone() },
      uHorizon: { value: STOPS[0].horizon.clone() },
      uBottom: { value: STOPS[0].bottom.clone() },
      uSunColor: { value: STOPS[0].sunColor.clone() },
      uSunDir: { value: STOPS[0].sunDir.clone() },
      uCloudTint: { value: STOPS[0].cloudTint.clone() },
      uTime: { value: 0 },
      uPhoto: { value: cloudPhoto },
      uPhotoMix: { value: 0 },
    }

    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(520, 40, 24), skyMat)
    scene.add(this.dome)

    // Bake realistic ambient PBR cubemap using PMREMGenerator so glass, brass & stone reflect natural sky
    try {
      const pmrem = new THREE.PMREMGenerator(renderer)
      const envScene = new THREE.Scene()
      const envDome = new THREE.Mesh(
        new THREE.SphereGeometry(40, 24, 16),
        new THREE.ShaderMaterial({
          vertexShader: SKY_VERT,
          fragmentShader: SKY_FRAG,
          uniforms: {
            uZenith: { value: new THREE.Color('#2563ab') },
            uHorizon: { value: new THREE.Color('#e9d4c0') },
            uBottom: { value: new THREE.Color('#3b4248') },
            uSunColor: { value: new THREE.Color('#ffe0b0') },
            uSunDir: { value: new THREE.Vector3(0.4, 0.45, -0.78).normalize() },
            uCloudTint: { value: new THREE.Color('#ffffff') },
            uTime: { value: 0 },
            uPhoto: { value: cloudPhoto },
            uPhotoMix: { value: 0 },
          },
          side: THREE.BackSide,
        }),
      )
      envScene.add(envDome)
      scene.environment = pmrem.fromScene(envScene, 0.04).texture
      scene.environmentIntensity = 0.65
      pmrem.dispose()
    } catch {
      // ignore if PMREM fails on legacy GPU
    }

    this.fog = new THREE.FogExp2(STOPS[0].fogColor.getHex(), STOPS[0].fogDensity)
    scene.fog = this.fog

    // Primary Sunlight with crisp soft shadows
    this.sun = new THREE.DirectionalLight(STOPS[0].sunColor, STOPS[0].sunIntensity)
    this.sun.castShadow = true
    const shadowSize = isMobile ? 1024 : 2048
    this.sun.shadow.mapSize.set(shadowSize, shadowSize)
    this.sun.shadow.camera.near = 4
    this.sun.shadow.camera.far = 160
    const d = 38
    this.sun.shadow.camera.left = -d
    this.sun.shadow.camera.right = d
    this.sun.shadow.camera.top = d
    this.sun.shadow.camera.bottom = -d
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.035
    scene.add(this.sun)
    scene.add(this.sun.target)

    // Natural Hemisphere Bounce
    this.hemi = new THREE.HemisphereLight(STOPS[0].hemiSky, STOPS[0].hemiGround, STOPS[0].hemiIntensity)
    scene.add(this.hemi)

    this.fillLight = new THREE.DirectionalLight('#a8c8f0', 0.32)
    this.fillLight.position.set(-24, 18, 28)
    scene.add(this.fillLight)

    // Starfield for dawn & twilight over Boyolali
    const starCount = isMobile ? 400 : 850
    const positions = new Float32Array(starCount * 3)
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(0.1 + Math.random() * 0.9)
      const r = 440
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
    }
    const starGeo = new THREE.BufferGeometry()
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    this.starMat = new THREE.PointsMaterial({
      color: '#fff8e8',
      size: 2.0,
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
      fog: false,
    })
    this.stars = new THREE.Points(starGeo, this.starMat)
    scene.add(this.stars)

    this.buildBirds(isMobile ? 6 : 12)
    scene.add(this.birdsGroup)
  }

  private buildBirds(count: number) {
    const wingGeo = new THREE.BoxGeometry(0.45, 0.025, 0.14)
    wingGeo.translate(0.22, 0, 0)
    const mat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.7 })
    const anchors = [
      new THREE.Vector3(0, 16, -20),
      new THREE.Vector3(18, 12, -55),
      new THREE.Vector3(-18, 14, -95),
      new THREE.Vector3(12, 11, -135),
      new THREE.Vector3(-8, 18, -200),
    ]
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group()
      const left = new THREE.Mesh(wingGeo, mat)
      const right = new THREE.Mesh(wingGeo, mat)
      right.scale.x = -1
      g.add(left, right)
      this.birdsGroup.add(g)
      this.birds.push({
        group: g,
        leftWing: left,
        rightWing: right,
        center: anchors[i % anchors.length].clone(),
        radius: 10 + (i % 4) * 4,
        speed: 0.22 + (i % 3) * 0.06,
        phase: (i / count) * Math.PI * 2,
        altitude: (i % 3) * 1.8,
      })
    }
  }

  update(progress: number, time: number, cameraPos: THREE.Vector3) {
    this.dome.position.copy(cameraPos)
    this.stars.position.copy(cameraPos)
    this.uniforms.uTime.value = time
    this.uniforms.uPhotoMix.value = THREE.MathUtils.smoothstep(progress, 0.08, 0.16) * 0.94

    let a = STOPS[0]
    let b = STOPS[STOPS.length - 1]
    for (let i = 0; i < STOPS.length - 1; i++) {
      if (progress >= STOPS[i].p && progress <= STOPS[i + 1].p) {
        a = STOPS[i]
        b = STOPS[i + 1]
        break
      }
    }
    const span = Math.max(1e-5, b.p - a.p)
    const rawT = Math.min(1, Math.max(0, (progress - a.p) / span))
    const t = rawT * rawT * (3 - 2 * rawT)

    this.uniforms.uZenith.value.lerpColors(a.zenith, b.zenith, t)
    this.uniforms.uHorizon.value.lerpColors(a.horizon, b.horizon, t)
    this.uniforms.uBottom.value.lerpColors(a.bottom, b.bottom, t)
    this.uniforms.uSunColor.value.lerpColors(a.sunColor, b.sunColor, t)
    this.uniforms.uSunDir.value.lerpVectors(a.sunDir, b.sunDir, t).normalize()
    this.uniforms.uCloudTint.value.lerpColors(a.cloudTint, b.cloudTint, t)

    this.currentZenith.copy(this.uniforms.uZenith.value)
    this.currentHorizon.copy(this.uniforms.uHorizon.value)
    aerialHaze.value.copy(this.currentHorizon).lerp(this.currentZenith, 0.18)
    this.currentSunDir.copy(this.uniforms.uSunDir.value)
    this.currentSunCol.copy(this.uniforms.uSunColor.value)
    this.currentMistStrength = THREE.MathUtils.lerp(a.mistStrength, b.mistStrength, t)

    this.sun.color.copy(this.currentSunCol)
    this.sun.intensity = THREE.MathUtils.lerp(a.sunIntensity, b.sunIntensity, t) * SUN_GAIN

    this.tmpDir.copy(this.currentSunDir).multiplyScalar(68)
    this.sun.target.position.set(cameraPos.x, cameraPos.y - 4, cameraPos.z - 16)
    this.sun.position.copy(this.sun.target.position).add(this.tmpDir)
    this.sun.target.updateMatrixWorld()

    this.hemi.color.lerpColors(a.hemiSky, b.hemiSky, t)
    this.hemi.groundColor.lerpColors(a.hemiGround, b.hemiGround, t)
    this.hemi.intensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, t) * SKY_GAIN

    this.fog.color.lerpColors(a.fogColor, b.fogColor, t)
    this.fog.density = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, t)

    this.starMat.opacity = THREE.MathUtils.lerp(a.starOpacity, b.starOpacity, t)

    for (const bird of this.birds) {
      const ang = time * bird.speed + bird.phase
      bird.group.position.set(
        bird.center.x + Math.cos(ang) * bird.radius,
        bird.center.y + bird.altitude + Math.sin(ang * 2) * 0.7,
        bird.center.z + Math.sin(ang) * bird.radius,
      )
      bird.group.rotation.y = -ang
      const flap = Math.sin(time * 7.2 + bird.phase * 4) * 0.5
      bird.leftWing.rotation.z = flap
      bird.rightWing.rotation.z = -flap
    }
  }
}
