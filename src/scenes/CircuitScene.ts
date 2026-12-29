import * as THREE from 'three'
import { createCanvasTexture } from '../islands/kit'
import { ENTRY } from '../film/entry'
import { AIR_GLSL, PHOTO_TONE, setHour, withAir } from '../world/Hour'
import { keepLens, lens, LENS_GLSL, SCREEN_VERTEX, ScreenPass, withLens } from '../world/Lens'
import { gltfLoader } from '../world/PhotoAssets'
import { air, ARCH, boardLight, boardUniforms, createBoard, createStudio, createTraces, createVias, INSIDE, type BoardData } from './circuit/board'
import { CodeWords, type PrintedWord } from './circuit/CodeWords'

/** Light given off by the small lamps and the bar on the memory */
const GLOW: Record<string, [number, number, number]> = {
  S_bar: [0.5, 1.3, 3.2],
  S_led_biru: [0.5, 1.7, 4.6],
  S_led_amber: [4.6, 2.0, 0.42],
  S_led_putih: [3.6, 4.0, 4.6],
}
const HALO = { biru: [0.05, 0.19, 0.6], amber: [0.55, 0.23, 0.05], putih: [0.36, 0.41, 0.5] } as const

const EXPOSURE = 1.35

/**
 * The glass of the display hangs over the south end of the board and looks north, tilted down by 13 degrees. One
 * glass, whatever its size on the desk, is seen from 38.6 m here when the room's camera has reached it.
 */
const TILT = THREE.MathUtils.degToRad(13)
const GLASS = new THREE.Vector3(60, 46, 440)
const REACH = 38.6
const OUT = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT))
const FRAME = new THREE.Matrix4()
  .makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, Math.cos(TILT), -Math.sin(TILT)), OUT)
  .setPosition(GLASS)
const EYE = GLASS.clone().addScaledVector(OUT, REACH)

/** `[share of the flight, position, look, field of view, bank in degrees]`, positions in the file's axes */
type Key = [number, [number, number, number], [number, number, number], number, number]
const PATH: Key[] = [
  [0, [60, -477.6, 54.7], [60, -404.5, 37.8], 34, 0],
  [0.12, [59.5, -430, 41], [58, -355, 22], 42, 0],
  [0.25, [57.5, -385, 26], [52, -315, 12], 48, 3],
  [0.36, [52, -345, 16.5], [42, -278, 8], 52, 8],
  [0.47, [41, -310, 12.6], [31, -238, 6.5], 52, 4],
  [0.58, [30, -272, 10.5], [22.5, -200, 6], 51, -5],
  [0.68, [22.5, -232, 9], [21, -160, 5.5], 49, -4],
  [0.78, [21.6, -190, 7], [20.6, -118, 5.5], 47, 0],
  [0.88, [22.1, -145, 4.4], [19.9, -88, 6], 45, 0],
  [1, [22.6, -112, 2.3], [19.2, -82, 6.6], 44, 0],
]

const ease = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b)

/**
 * Smooth curve through all keys that keeps its pace where they are unevenly spaced.
 * `first` and `last` are the speeds at both ends, where other cameras take over.
 */
function along(pick: (k: Key) => number, f: number, first?: number, last?: number): number {
  let i = 0
  while (i < PATH.length - 2 && f > PATH[i + 1][0]) i++
  const slope = (k: number) => {
    if (k === 0 && first !== undefined) return first
    if (k === PATH.length - 1 && last !== undefined) return last
    const a = PATH[Math.max(0, k - 1)]
    const b = PATH[Math.min(PATH.length - 1, k + 1)]
    return (pick(b) - pick(a)) / (b[0] - a[0])
  }
  const [a, b] = [PATH[i], PATH[i + 1]]
  const w = b[0] - a[0]
  const x = THREE.MathUtils.clamp((f - a[0]) / w, 0, 1)
  const x2 = x * x
  const x3 = x2 * x
  return (
    pick(a) * (2 * x3 - 3 * x2 + 1) + slope(i) * w * (x3 - 2 * x2 + x) + pick(b) * (3 * x2 - 2 * x3) + slope(i + 1) * w * (x3 - x2)
  )
}

/** A display of the room as the board needs to know it */
export interface Window3D {
  frame: THREE.Matrix4
  width: number
  height: number
  /** Distance at which it just covers the viewport */
  cover: number
  /** Metres per ENTRY unit at which the room's camera gets there */
  speed: number
}

/**
 * The inside of the computer: a circuit board on which 3 m stand for a millimetre, in the very metres of the Boyolali
 * model. Its bus runs onto the lines of the road, so the way out of the computer is the main arch of the gate.
 */
export class CircuitScene {
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 1500)
  ready = false
  private readonly scene = new THREE.Scene()
  private readonly words = new CodeWords()
  private readonly raw: THREE.WebGLRenderTarget
  private readonly develop: ScreenPass
  private readonly warp = { value: 0 }
  private readonly size = new THREE.Vector2(1, 1)
  private readonly pose = { pos: EYE.clone(), turn: new THREE.Quaternion(), fov: 34, shift: new THREE.Vector2() }
  /** Speed through the glass, metres per ENTRY unit */
  private launch = 2.6
  private lastFrame = -1

  constructor(isMobile: boolean) {
    this.raw = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', samples: isMobile ? 2 : 4 })
    // Finished like a picture for the canvas (tone curve, sRGB); its alpha carries how far out of focus every point is
    ;(this.raw as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true
    this.develop = new ScreenPass(
      new THREE.ShaderMaterial({
        uniforms: { tRaw: { value: this.raw.texture }, uPx: { value: new THREE.Vector2() }, uLens: lens.uLens, uWarp: this.warp },
        vertexShader: SCREEN_VERTEX,
        fragmentShader: /* glsl */ `
          uniform sampler2D tRaw; uniform vec2 uPx; uniform float uWarp; varying vec2 vUv;
          ${LENS_GLSL}
          void main() {
            // Thick glass bends the rim of the picture while the camera passes through it
            vec2 p = vUv - 0.5;
            vec2 uv = 0.5 + p * (1.0 - uWarp * 0.16 * dot(p, p));
            gl_FragColor = vec4(through(tRaw, uv, uPx), 1.0);
            // Breaks up the steps an 8-bit screen shows in the dark air
            gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 170.0;
          }`,
      }),
    )
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1200, 24, 12),
      withLens(
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          uniforms: { ...air },
          vertexShader: /* glsl */ `
            varying vec3 vDir;
            void main() {
              vDir = position;
              vec3 transformed = position;
              #include <project_vertex>
            }`,
          fragmentShader: /* glsl */ `
            varying vec3 vDir;
            ${AIR_GLSL}
            void main() {
              gl_FragColor = vec4(airLight(normalize(vDir)), 1.0);
              #include <tonemapping_fragment>
              #include <colorspace_fragment>
            }`,
        }),
      ),
    )
    dome.name = 'udara'
    dome.renderOrder = -10
    dome.frustumCulled = false
    this.scene.add(dome)
    // Only for highlights; all diffuse light is baked
    const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(1, 0.64, 0.34), 2.3)
    sun.position.set(-34, 27, -100)
    this.scene.add(sun)
  }

  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const [gltf, data] = await Promise.all([
      gltfLoader.loadAsync('/models/sirkuit.glb'),
      fetch('/models/sirkuit.json').then((r) => r.json() as Promise<BoardData>),
    ])
    const looks = new Map<string, THREE.Material>()
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const from = o.material as THREE.MeshStandardMaterial
      let look = looks.get(from.name)
      if (!look) {
        const glow = GLOW[from.name]
        if (glow) {
          const lamp = new THREE.MeshStandardMaterial({ color: '#000', roughness: 1, envMapIntensity: 0 })
          lamp.emissive.setRGB(...glow)
          look = withLens(withAir(lamp))
        } else {
          const m = new THREE.MeshStandardMaterial({ name: from.name, roughness: from.roughness, metalness: from.metalness })
          m.color.copy(from.color)
          look = withLens(withAir(boardLight(m, 'vertex')))
        }
        looks.set(from.name, look)
      }
      o.material = look
      o.matrixAutoUpdate = false
    })
    const board = createBoard()
    const traces = createTraces(data.jalur)
    const vias = createVias(data.via)
    for (const part of [board, traces, vias])
      part.traverse((o) => {
        if (o instanceof THREE.Mesh) o.material = withLens(withAir(o.material as THREE.MeshStandardMaterial))
      })
    this.scene.add(gltf.scene, board, traces, vias, this.halos(data.lampu), ...this.wayOut())

    const pmrem = new THREE.PMREMGenerator(renderer)
    this.scene.environment = pmrem.fromScene(createStudio(), 0, 1, 2000, { size: 256, position: new THREE.Vector3(32, 12, 290) }).texture
    pmrem.dispose()
    // Compiled for the picture it is drawn into; compile() reads that before the first await
    renderer.setRenderTarget(this.raw)
    const compiled = renderer.compileAsync(this.scene, this.camera)
    renderer.setRenderTarget(null)
    await compiled
    this.ready = true
  }

  /** A soft bloom over every lamp on the board */
  private halos(rows: BoardData['lampu']): THREE.Points {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flatMap(([x, y, z]) => [x, z + 1.2, -y]), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(rows.flatMap(([, , , c]) => [...HALO[c]]), 3))
    const map = createCanvasTexture(64, 64, (ctx, w, h) => {
      const r = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
      for (let i = 0; i <= 10; i++) r.addColorStop(i / 10, `rgba(255,255,255,${Math.pow(1 - i / 10, 3.6).toFixed(4)})`)
      ctx.fillStyle = r
      ctx.fillRect(0, 0, w, h)
    })
    const points = new THREE.Points(g, keepLens(new THREE.PointsMaterial({ map, size: 17, vertexColors: true, fog: false, toneMapped: false }), true))
    points.frustumCulled = false
    points.renderOrder = 4
    return points
  }

  /** Daylight in the arch of the gate at the end of the bus, and the glow around it */
  private wayOut(): THREE.Object3D[] {
    const { x, half, straight, rise, z } = ARCH
    const outline = new THREE.Shape()
    outline.moveTo(x - half, 0)
    outline.lineTo(x + half, 0)
    outline.lineTo(x + half, straight)
    outline.absellipse(x, straight, half, rise, 0, Math.PI, false)
    outline.lineTo(x - half, 0)
    const light = new THREE.MeshStandardMaterial({ color: '#000', roughness: 1, envMapIntensity: 0 })
    light.emissive.setRGB(3.6, 2.9, 2.0)
    const opening = new THREE.Mesh(new THREE.ShapeGeometry(outline, 24), withLens(withAir(light)))
    opening.position.z = z

    const map = createCanvasTexture(128, 128, (ctx, w, h) => {
      const r = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
      // Falls off as fast as light looks on a display, so no rim shows where it ends
      for (let i = 0; i <= 12; i++) r.addColorStop(i / 12, `rgba(255,255,255,${(0.8 * Math.pow(1 - i / 12, 4.2)).toFixed(4)})`)
      ctx.fillStyle = r
      ctx.fillRect(0, 0, w, h)
    })
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(130, 84),
      keepLens(new THREE.MeshBasicMaterial({ map, color: new THREE.Color().setRGB(0.5, 0.33, 0.16), fog: false, toneMapped: false }), true),
    )
    glow.position.set(x, straight * 0.7, z + 1)
    glow.renderOrder = 3
    return [opening, glow]
  }

  resize(width: number, height: number) {
    this.size.set(width, height)
    this.raw.setSize(width, height)
    ;(this.develop.material.uniforms.uPx.value as THREE.Vector2).set(1 / width, 1 / height)
  }

  /** The words that will fly: called whenever the display starts to clear */
  takeWords(display: THREE.Texture, words: readonly PrintedWord[], window: Window3D) {
    const k = REACH / window.cover
    this.words.take(display, words, FRAME, window.width * k, window.height * k, EYE)
  }

  /** Sees the board through a display of the room: same angles, every length grown to the size of the board */
  lookThrough(window: Window3D, eye: THREE.PerspectiveCamera) {
    const k = REACH / window.cover
    eye.updateMatrixWorld()
    const m = new THREE.Matrix4()
      .copy(FRAME)
      .multiply(new THREE.Matrix4().makeScale(k, k, k))
      .multiply(window.frame.clone().invert())
      .multiply(eye.matrixWorld)
    const { pose } = this
    this.launch = window.speed * k
    m.decompose(pose.pos, pose.turn, new THREE.Vector3())
    pose.fov = eye.fov
    if (eye.view?.enabled) pose.shift.set(eye.view.offsetX / eye.view.fullWidth, eye.view.offsetY / eye.view.fullHeight)
    else pose.shift.set(0, 0)
    this.applyPose()
    this.focus(210, 100)
    this.warp.value = 0
  }

  private readonly goal = { pos: new THREE.Vector3(), turn: new THREE.Quaternion(), look: new THREE.Vector3(), m: new THREE.Matrix4() }

  /**
   * Flies over the board and comes to rest in the first camera of the place outside.
   * @param f 0..1 through the flight
   */
  fly(f: number, elapsed: number, dt: number, pointerX: number, pointerY: number, isPortrait: boolean, outside: THREE.PerspectiveCamera | null) {
    const { goal, pose } = this
    // Goes on as fast as the room's camera came through the glass, and slows down to walking pace in front of the gate
    const length = ENTRY.flight[1] - ENTRY.flight[0]
    const [down, north] = [-OUT.y * this.launch * length, OUT.z * this.launch * length]
    const walk = 0.45 * length
    goal.pos.set(along((k) => k[1][0], f, 0), along((k) => k[1][2], f, down), -along((k) => k[1][1], f, north, walk))
    goal.look.set(along((k) => k[2][0], f, 0), along((k) => k[2][2], f, down), -along((k) => k[2][1], f, north, walk))
    const free = ease(0, 0.2, f)
    goal.pos.x += pointerX * 1.3 * free
    goal.pos.y += pointerY * 0.7 * free
    goal.m.lookAt(goal.pos, goal.look, THREE.Object3D.DEFAULT_UP)
    goal.turn.setFromRotationMatrix(goal.m)
    const bank = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(along((k) => k[4], f)))
    goal.turn.multiply(bank)
    let fov = along((k) => k[3], f) + (isPortrait ? 15 * ease(0, 0.34, f) : 0)
    let shiftX = 0
    let shiftY = 0

    const out = outside ? ease(0.7, 0.985, f) : 0
    if (outside && out > 0) {
      // Only what the other camera differs by: it stands still until its own place begins
      const end = PATH[PATH.length - 1][1]
      goal.pos.x += (outside.position.x - end[0]) * out
      goal.pos.y += (outside.position.y - end[2]) * out
      goal.pos.z += (outside.position.z + end[1]) * out
      goal.turn.slerp(outside.quaternion, out)
      fov = THREE.MathUtils.lerp(fov, outside.fov, out)
      const v = outside.view
      if (v?.enabled) {
        shiftX = (v.offsetX / v.fullWidth) * out
        shiftY = (v.offsetY / v.fullHeight) * out
      }
    }
    const jumped = elapsed - this.lastFrame > 0.4
    this.lastFrame = elapsed
    // Exact at both ends, where other cameras take over
    const damp = jumped ? 1 : THREE.MathUtils.lerp(1 - Math.exp(-dt * 11), 1, Math.max(ease(0.9, 0.985, f), 1 - ease(0, 0.03, f)))
    pose.pos.lerp(goal.pos, damp)
    pose.turn.slerp(goal.turn, damp)
    pose.fov += (fov - pose.fov) * damp
    pose.shift.x += (shiftX - pose.shift.x) * damp
    pose.shift.y += (shiftY - pose.shift.y) * damp
    this.applyPose()
    this.focus(THREE.MathUtils.lerp(110, 52, ease(0.05, 0.35, f)), 125 * (1 - ease(0.7, 0.93, f)))
    this.warp.value = Math.sin(Math.PI * THREE.MathUtils.clamp(f / 0.16, 0, 1))
  }

  private applyPose() {
    const { camera, pose } = this
    const w = window.innerWidth
    const h = window.innerHeight
    camera.position.copy(pose.pos)
    camera.quaternion.copy(pose.turn)
    camera.fov = pose.fov
    camera.aspect = w / Math.max(1, h)
    camera.setViewOffset(w, h, w * pose.shift.x, h * pose.shift.y, w, h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  /** @param strength blur in pixels per 1/m of defocus on a screen 720 pixels high */
  private focus(distance: number, strength: number) {
    const k = this.size.y / 720
    lens.uLens.value.set(strength * k, 1 / distance, 9 * k)
  }

  /**
   * @param clear 0..1 the words of the display have come off the glass
   * @param daylight 0..1 light from the arch on the board
   */
  update(time: number, clear: number, spread: number, fly: number, daylight: number) {
    boardUniforms.uTime.value = time
    boardUniforms.uDaylight.value = daylight
    this.words.update(clear * (1 - ease(0.86, 1, fly)), spread, ease(0, 1, fly), time)
  }

  /** Draws the board, develops it through the lens and lays the words over it */
  draw(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget | null) {
    const { toneMapping, toneMappingExposure, autoClear } = renderer
    setHour(INSIDE)
    this.scene.getObjectByName('udara')!.position.copy(this.camera.position)
    renderer.toneMapping = PHOTO_TONE
    renderer.toneMappingExposure = EXPOSURE
    renderer.setRenderTarget(this.raw)
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(out)
    this.develop.draw(renderer)
    if (this.words.shown) {
      renderer.autoClear = false
      renderer.render(this.words.scene, this.camera)
      renderer.autoClear = autoClear
    }
    renderer.setRenderTarget(null)
    renderer.toneMapping = toneMapping
    renderer.toneMappingExposure = toneMappingExposure
  }

  dispose() {
    this.raw.dispose()
    this.develop.dispose()
  }
}
