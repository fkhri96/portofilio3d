import * as THREE from 'three'
import { lookAround, type LookPlace } from '../engine/lookAround'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { PROFILE } from '../data/profile'
import { getMaterials } from '../engine/materials'
import { applyBakedLight, gltfLoader, photoTexture, projectAndBake } from '../world/PhotoAssets'
import { CAVE_LENGTH, caveWalk, GATE_FIRST, GATE_STEP } from './caveLayout'

const { clamp, lerp, smoothstep } = THREE.MathUtils

/** Centre line of the passage, straightening toward the daylight */
function caveAxis(s: number, out = new THREE.Vector3()): THREE.Vector3 {
  const k = clamp((CAVE_LENGTH - 22 - s) / 28, 0, 1)
  const h = k * k * (3 - 2 * k)
  return out.set((Math.sin(s * 0.064) * 2.3 + Math.sin(s * 0.028 + 0.6) * 1.45) * h, 0, -s)
}

const before = new THREE.Vector3()
const after = new THREE.Vector3()
function caveSide(s: number, out = new THREE.Vector3()): THREE.Vector3 {
  caveAxis(s - 0.06, before)
  caveAxis(s + 0.06, after).sub(before).normalize()
  return out.set(-after.z, 0, after.x)
}

const SLAB_W = 1280
const SLAB_H = 780
const FONT = '"Plus Jakarta Sans", sans-serif'

/** Lettering for one slate slab: `photo` is painted on the stone, `glow` keeps the letters readable in the dark */
function slabTextures(gate: (typeof PROFILE.skillGates)[number]) {
  const make = () => {
    const cv = document.createElement('canvas')
    cv.width = SLAB_W
    cv.height = SLAB_H
    return cv
  }
  const photo = make()
  const glow = make()
  const p = photo.getContext('2d')!
  const g = glow.getContext('2d')!
  p.fillStyle = '#33373b'
  p.fillRect(0, 0, SLAB_W, SLAB_H)
  g.fillStyle = '#000'
  g.fillRect(0, 0, SLAB_W, SLAB_H)

  const letters = () => {
    for (const c of [p, g]) {
      c.textBaseline = 'alphabetic'
      c.fillStyle = '#f3efe6'
      let size = 116
      do {
        c.font = `800 ${size}px ${FONT}`
        size -= 4
      } while (c.measureText(gate.title).width > SLAB_W - 200)
      c.fillText(gate.title, 100, 216)
      const rows = gate.items.length > 5 ? Math.ceil(gate.items.length / 2) : gate.items.length
      const gap = Math.min(88, 400 / rows)
      gate.items.forEach((item, i) => {
        const x = 104 + Math.floor(i / rows) * 560
        const y = 338 + (i % rows) * gap
        c.fillStyle = gate.accent
        c.beginPath()
        c.arc(x + 9, y - 15, 9, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = '#e9e5db'
        c.font = `600 46px ${FONT}`
        c.fillText(item, x + 40, y)
      })
    }
  }
  letters()

  const wrap = (cv: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    t.flipY = false
    t.anisotropy = 8
    return t
  }
  const map = wrap(photo)
  const emissive = wrap(glow)
  const stone = new Image()
  stone.onload = () => {
    p.drawImage(stone, 0, 0, SLAB_W, SLAB_W)
    p.fillStyle = 'rgba(16, 19, 23, 0.45)'
    p.fillRect(0, 0, SLAB_W, SLAB_H)
    letters()
    map.needsUpdate = true
  }
  stone.src = '/textures/jamgadang/sabak_diff.webp'
  // The heading font may arrive after the first drawing
  void document.fonts.load(`800 100px ${FONT}`).then(() => {
    if (stone.complete) stone.onload?.(new Event('load'))
    g.fillStyle = '#000'
    g.fillRect(0, 0, SLAB_W, SLAB_H)
    letters()
    map.needsUpdate = true
    emissive.needsUpdate = true
  })
  return { map, emissive }
}

/** Still, tea-dark water with rings where drops fall from the roof */
const STREAM = {
  name: 'AirGoa',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    tRipple: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    ...THREE.UniformsLib.fog,
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    attribute vec4 aCat;
    varying vec4 vMirror; varying vec3 vWorld; varying vec2 vDeep;
    #include <fog_pars_vertex>
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      vDeep = aCat.rg;
      vec4 mvPosition = viewMatrix * vec4(vWorld, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tRipple; uniform float uTime;
    varying vec4 vMirror; varying vec3 vWorld; varying vec2 vDeep;
    #include <common>
    #include <fog_pars_fragment>
    float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
    void main() {
      vec2 q = vWorld.xz;
      vec2 slope = (texture2D(tRipple, q * 0.16 + uTime * vec2(0.004, 0.012)).xy * 2.0 - 1.0) * 0.016;
      vec2 cell = floor(q / 2.6);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        vec2 c = cell + vec2(i, j);
        float seed = h1(c);
        if (seed > 0.42) continue;
        float life = fract(uTime * (0.16 + seed * 0.2) + seed * 9.0);
        vec2 d = q - (c + 0.25 + 0.5 * vec2(h1(c + 3.1), h1(c + 7.7))) * 2.6;
        float r = length(d) + 1e-4, front = life * 1.5;
        slope += d / r * sin((r - front) * 34.0) * exp(-pow((r - front) * 6.5, 2.0)) * (1.0 - life) * 0.16;
      }
      vec3 V = normalize(cameraPosition - vWorld);
      vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
      float fres = 0.04 + 0.96 * pow(1.0 - max(dot(N, V), 0.0), 3.6);
      vec3 mirror = texture2D(tDiffuse, clamp(vMirror.xy / vMirror.w + slope * vec2(0.9, 1.6), 0.002, 0.998)).rgb;
      vec3 body = mix(vec3(0.020, 0.019, 0.013), vec3(0.004, 0.009, 0.009), vDeep.x);
      vec3 col = mix(body, mirror, min(fres * 1.05, 0.95));
      float rim = smoothstep(0.0, 0.8, vDeep.y);
      gl_FragColor = vec4(col, rim * max(fres, mix(0.35, 0.92, vDeep.x)));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
}

const LOOK: LookPlace = { left: 180, right: 180, up: 60, down: 50 }

/**
 * The Stack: a natural limestone cave behind Air Terjun Baburai, modelled and lit in Blender.
 * Skills are lettered on slate slabs leaning against the rock along the stream.
 */
export class CaveTunnelScene {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  ready = false

  private readonly slabs = PROFILE.skillGates.map((_, i) => {
    const s = GATE_FIRST + i * GATE_STEP
    const sideSign = i % 2 === 0 ? -1 : 1
    const pos = caveAxis(s).addScaledVector(caveSide(s), sideSign * 2.35)
    pos.y = 1.42
    return { s, sideSign, pos, face: null as THREE.MeshStandardMaterial | null }
  })
  private stream: THREE.ShaderMaterial | null = null
  private readonly head = new THREE.DirectionalLight('#ffd9ad', 1.5)
  private readonly glow: THREE.Sprite
  private readonly beyond: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>
  private readonly dust: THREE.Points

  private readonly curPos = new THREE.Vector3(0, 1.65, 0)
  private readonly curLook = new THREE.Vector3(0, 1.75, -10)
  private readonly goalPos = new THREE.Vector3()
  private readonly goalLook = new THREE.Vector3()
  private readonly centre = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly ahead = new THREE.Vector3()
  private lastFrame = -1

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly isMobile: boolean,
  ) {
    this.scene.background = new THREE.Color('#020202')
    this.scene.fog = new THREE.FogExp2('#0b0806', 0.017)
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.15, 160)
    this.scene.add(this.head, this.head.target)

    // Evening sky and leaves seen through the exit
    this.beyond = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 18),
      new THREE.ShaderMaterial({
        fog: false,
        uniforms: { uGain: { value: 1 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: /* glsl */ `
          uniform float uGain; varying vec2 vUv;
          float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
          float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
          void main() {
            float leaf = n(vUv * vec2(30.0, 22.0)) * 0.6 + n(vUv * vec2(74.0, 52.0)) * 0.4;
            float trees = smoothstep(0.52, 0.30, vUv.y + (n(vUv * vec2(9.0, 3.0)) - 0.5) * 0.30 + leaf * 0.06);
            vec3 sky = mix(vec3(1.62, 1.02, 0.62), vec3(1.10, 0.82, 0.92), vUv.y);
            vec3 green = mix(vec3(0.30, 0.25, 0.12), vec3(0.86, 0.66, 0.32), leaf);
            gl_FragColor = vec4(mix(sky, green, trees * 0.75) * uGain, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.beyond.position.set(0, 4.4, -(CAVE_LENGTH + 11))
    this.glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getMaterials().mistPuff,
        color: new THREE.Color(1.42, 1.02, 0.74),
        transparent: true,
        depthWrite: false,
        fog: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.glow.position.set(0, 2.2, -(CAVE_LENGTH - 0.5))
    this.scene.add(this.beyond, this.glow)

    const count = isMobile ? 120 : 280
    const at = new Float32Array(count * 3)
    const c = new THREE.Vector3()
    const r = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      const s = ((i + 0.5) / count) * CAVE_LENGTH
      caveAxis(s, c).addScaledVector(caveSide(s, r), (((i * 0.618) % 1) - 0.5) * 4.6)
      at.set([c.x, 0.3 + ((i * 0.7549) % 1) * 3.4, c.z], i * 3)
    }
    this.dust = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)),
      new THREE.PointsMaterial({ map: getMaterials().mistPuff, color: '#ffe2bd', size: 0.05, transparent: true, opacity: 0.5, depthWrite: false }),
    )
    this.scene.add(this.dust)
  }

  async load(): Promise<void> {
    const gltf = await gltfLoader.loadAsync('/models/goa-baburai.glb')
    const root = gltf.scene
    root.updateMatrixWorld(true)
    const rock = (scale: number, roughness: number) => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness })
      return {
        m,
        ground: { flat: 'rock_face_03', steep: 'rock_face_03', flatSize: scale, steepSize: scale, relief: 1.5, natural: 0.1, enclosed: true },
      }
    }
    const wall = rock(2.8, 0.52)
    const small = rock(1.5, 0.5)
    const lightmap = photoTexture('/textures/goa/lm_goa.webp', true, false, 4)
    const wallMat = projectAndBake(wall.m, wall.ground, { kind: 'map', texture: lightmap, channel: 0 })
    const stoneMat = projectAndBake(small.m, small.ground, { kind: 'vertex' })
    const lampMat = new THREE.MeshStandardMaterial({ color: '#0c0b0a', roughness: 0.5 })
    const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.75, 0.95) })

    let water: THREE.Mesh | null = null
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const owner = /^G_[a-z]+\d?/.exec(o.name)?.[0] ?? /^G_[a-z]+\d?/.exec(o.parent?.name ?? '')?.[0] ?? ''
      const material = (o.material as THREE.Material).name
      if (owner === 'G_air') water = o
      else if (owner === 'G_dinding') o.material = wallMat
      else if (owner === 'G_lampu') {
        o.material = material === 'BYL_nyala' ? bulbMat : lampMat
        if (material === 'BYL_nyala') this.addHalos(o.geometry as THREE.BufferGeometry)
      } else if (owner.startsWith('G_papan')) {
        const i = Number(owner.slice(-1)) - 1
        o.material = this.slabs[i].face = this.slabMaterial(i)
      } else o.material = stoneMat
    })
    this.scene.add(root)
    if (water) this.addStream(water)

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(this.scene, 0.03, 0.2, 60, { position: caveAxis(50).setY(1.9) }).texture
    this.scene.environmentIntensity = 1.6
    pmrem.dispose()
    // The stream mirrors the cave in a picture of its own, for which every material needs a second program
    const mirror = new THREE.WebGLRenderTarget(4, 4)
    const seen = this.renderer.compileAsync(this.scene, this.camera)
    this.renderer.setRenderTarget(mirror)
    const mirrored = this.renderer.compileAsync(this.scene, this.camera)
    this.renderer.setRenderTarget(null)
    await Promise.all([seen, mirrored])
    mirror.dispose()
    this.ready = true
  }

  private slabMaterial(i: number): THREE.MeshStandardMaterial {
    const { map, emissive } = slabTextures(PROFILE.skillGates[i])
    const m = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: emissive,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.2,
      normalMap: photoTexture('/textures/jamgadang/sabak_nor.webp', false),
      roughness: 0.6,
    })
    applyBakedLight(m, { kind: 'vertex' })
    return m
  }

  private addStream(source: THREE.Mesh) {
    source.removeFromParent()
    const g = source.geometry.clone().applyMatrix4(source.matrixWorld)
    g.setAttribute('aCat', g.attributes.color)
    g.deleteAttribute('color')
    g.rotateX(Math.PI / 2)
    const k = this.isMobile ? 0.4 : 0.6
    const mirror = new Reflector(g, {
      shader: STREAM,
      clipBias: 0.001,
      textureWidth: Math.round(Math.min(1920, window.innerWidth) * k),
      textureHeight: Math.round(Math.min(1080, window.innerHeight) * k),
      multisample: 0,
    })
    mirror.rotation.x = -Math.PI / 2
    mirror.renderOrder = 1
    // Every other frame is enough for a dark, rippled stream
    const draw = mirror.onBeforeRender
    let odd = false
    mirror.onBeforeRender = (...args) => {
      odd = !odd
      if (odd) draw.apply(mirror, args)
    }
    this.stream = mirror.material as THREE.ShaderMaterial
    this.stream.transparent = true
    this.stream.fog = true
    this.stream.uniforms.tRipple.value = getMaterials().waterRipple
    this.scene.add(mirror)
  }

  /** Every lamp disc is a ten-sided fan; its centre carries a soft halo of lit dust */
  private addHalos(discs: THREE.BufferGeometry) {
    const p = discs.attributes.position as THREE.BufferAttribute
    const at: number[] = []
    for (let i = 0; i + 9 < p.count; i += 10) {
      let x = 0
      let y = 0
      let z = 0
      for (let k = 0; k < 10; k++) {
        x += p.getX(i + k) / 10
        y += p.getY(i + k) / 10
        z += p.getZ(i + k) / 10
      }
      at.push(x, y, z)
    }
    const halos = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)),
      new THREE.PointsMaterial({
        map: getMaterials().mistPuff,
        color: new THREE.Color(0.55, 0.34, 0.16),
        size: 1.5,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    halos.renderOrder = 3
    this.scene.add(halos)
  }

  update(caveT: number, time: number, dt: number, pointerX: number, pointerY: number, isPortrait: boolean) {
    const t = clamp(caveT, 0, 1)
    const s = caveWalk(t)
    caveAxis(s, this.centre)
    caveSide(s, this.right)
    caveAxis(Math.min(CAVE_LENGTH + 8, s + 9.5), this.ahead)

    let aside = 0
    let pullX = 0
    let pullZ = 0
    let weight = 0
    for (const slab of this.slabs) {
      const d = slab.s - s
      if (d > 0.8 && d < 12.5) {
        const w = smoothstep(12.5 - d, 0, 6.3) * smoothstep(d, 0.8, 3.4)
        aside -= slab.sideSign * (isPortrait ? 1.05 : 0.85) * w
        pullX += slab.pos.x * w
        pullZ += slab.pos.z * w
        weight += w
      }
      if (slab.face) slab.face.emissiveIntensity = 0.1 + 0.3 * smoothstep(15 - d, 0, 9)
    }

    this.goalPos.set(
      this.centre.x + this.right.x * aside + pointerX * 0.2,
      1.62 + pointerY * 0.12 + Math.sin(time * 0.8) * 0.015,
      this.centre.z + this.right.z * aside,
    )
    this.goalLook.set(this.ahead.x, 1.95, this.ahead.z)
    if (weight > 0.01) {
      const most = isPortrait ? 0.97 : 0.74
      const pull = Math.min(most, weight * most)
      this.goalLook.set(lerp(this.ahead.x, pullX / weight, pull), lerp(1.95, 1.62, pull), lerp(this.ahead.z, pullZ / weight, pull))
    }
    const damp = time - this.lastFrame > 0.4 ? 1 : 1 - Math.exp(-dt * 5.8)
    this.lastFrame = time
    this.curPos.lerp(this.goalPos, damp)
    this.curLook.lerp(this.goalLook, damp)

    const cam = this.camera
    cam.position.copy(this.curPos)
    cam.lookAt(this.curLook)
    const w = window.innerWidth
    const h = window.innerHeight
    cam.aspect = w / Math.max(1, h)
    cam.fov = isPortrait ? 74 : 52
    cam.clearViewOffset()
    cam.updateProjectionMatrix()
    lookAround.apply(cam, LOOK)

    // Light from beside the walker brings out the relief of the rock photo and its wet highlights
    this.head.position.copy(cam.position).addScaledVector(this.right, -2.4)
    this.head.position.y += 2.6
    this.head.target.position.copy(this.ahead)

    const out = smoothstep(t, 0.62, 0.985)
    this.glow.scale.setScalar(5 + out * 17)
    this.glow.material.opacity = 0.34 + out * 0.66
    this.beyond.material.uniforms.uGain.value = 1 + out * 1.4
    this.dust.position.y = Math.sin(time * 0.5) * 0.06
    if (this.stream) this.stream.uniforms.uTime.value = time
  }
}
