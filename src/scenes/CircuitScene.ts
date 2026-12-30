import * as THREE from 'three'
import { calm } from '../engine/tour'
import { ENTRY, through } from '../film/entry'
import { EXIT } from '../film/exit'
import { hour as hourOf, PHOTO_TONE, setHour, withAir } from '../world/Hour'
import { cropTarget, lens, LensPass, withLens } from '../world/Lens'
import { gltfLoader } from '../world/PhotoAssets'
import { BATTERY, createBatteryTop } from './circuit/battery'
import { WALL, type BoardData } from './circuit/data'
import { Dust } from './circuit/dust'
import { createGrain, etch } from './circuit/etching'
import { Outside } from './circuit/outside'
import { placeSmallParts } from './circuit/smallParts'
import { createBoard, createSurroundings, inside, loadLight, partSurface, printSurface, smallSurface, type Surroundings } from './circuit/surfaces'

/** Light given off by the small lamps */
const GLOW: Record<string, [number, number, number]> = {
  S_led_hijau: [0.35, 5.2, 1.0],
  S_led_amber: [5.2, 2.0, 0.24],
}

/** Exposure for the dark of the case, and what is left of it when the eye has got used to the daylight behind the slots */
const EXPOSURE = { inside: 1.35, daylight: 0.72 }
/** How many times too bright the daylight is before that */
const GLARE = 3.4

/** Air inside the case: next to nothing, a little brighter towards the slots */
const AIR = {
  sunDir: new THREE.Vector3(-0.05, 0.06, -1).normalize(),
  sun: [1, 0.86, 0.68],
  sky: [0.05, 0.05, 0.05],
  ground: [0.02, 0.02, 0.02],
  air: { color: [0.004, 0.0045, 0.005], glow: [0.05, 0.042, 0.032], clear: 900 },
} as const

/** The two lamps of the case at both hours: on the side of the glass, through the slots, and what is mirrored of these */
interface CaseLight {
  above: [number, number, number]
  slots: [number, number, number]
  outside: [number, number, number]
}
const AFTERNOON: CaseLight = { above: [0.9, 0.9, 0.9], slots: [1.4, 1.1, 0.8], outside: [2.6, 2.4, 2.1] }
const EVENING: CaseLight = { above: [1.12, 0.86, 0.6], slots: [0.4, 0.6, 1.05], outside: [0.7, 1.05, 1.9] }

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

/** The way back, `[share, position, tilt and heading in degrees, field of view]`. How high it begins depends on the screen, see `back`. */
type BackKey = [number, [number, number, number], [number, number], number]
const WAY_BACK: BackKey[] = [
  [0, [BATTERY.x, -BATTERY.z, 80], [-90, 0], 46],
  [0.17, [-46, -186, 89], [-84, 0], 47],
  [0.345, [-39, -232, 93], [-62, 2], 50],
  [0.505, [-15, -300, 85], [-42, 3], 50],
  [0.68, [21, -376, 71], [-26, 2], 46],
  [0.85, [46.5, -437, 61], [-16.5, 1], 39],
  [1, [60, -477.6, 54.7], [-13, 0], 34],
]

/** The battery as a dial: x east, y north, z up. A metre on the dial of Jam Gadang is 30 m here. */
const BATTERY_FRAME = new THREE.Matrix4()
  .makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0))
  .setPosition(BATTERY.x, BATTERY.top, BATTERY.z)
const DIAL_SCALE = 30
const CELL = new THREE.Vector3(BATTERY.x, BATTERY.top, BATTERY.z)
/** Blur in pixels per 1/m of defocus on a screen 720 pixels high: how wide the aperture of the macro lens is open */
const APERTURE = 420
/** Largest disc on a screen 720 pixels high */
const WIDEST = 19

const ease = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b)

/**
 * Smooth curve through all keys that keeps its pace where they are unevenly spaced.
 * `first` and `last` are the speeds at both ends, where other cameras take over.
 */
function along<K extends [number, ...unknown[]]>(path: readonly K[], pick: (k: K) => number, f: number, first?: number, last?: number): number {
  let i = 0
  while (i < path.length - 2 && f > path[i + 1][0]) i++
  const slope = (k: number) => {
    if (k === 0 && first !== undefined) return first
    if (k === path.length - 1 && last !== undefined) return last
    const a = path[Math.max(0, k - 1)]
    const b = path[Math.min(path.length - 1, k + 1)]
    return (pick(b) - pick(a)) / (b[0] - a[0])
  }
  const [a, b] = [path[i], path[i + 1]]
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
 * The inside of the computer: a mainboard on which 3 m stand for a millimetre, in the very metres of the Boyolali model.
 * The road of Boyolali begins right behind its edge, outside a slot in the steel wall of the case.
 */
export class CircuitScene {
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 1500)
  /** What lies outside the case, seen through its slots */
  readonly outside = new Outside()
  ready = false
  private gone = false
  private readonly scene = new THREE.Scene()
  private readonly dust: Dust
  private readonly raw: THREE.WebGLRenderTarget
  private readonly develop: LensPass
  private readonly size = new THREE.Vector2(1, 1)
  private readonly pose = { pos: EYE.clone(), turn: new THREE.Quaternion(), fov: 34, shift: new THREE.Vector2() }
  /** Speed through the glass, metres per ENTRY unit */
  private launch = 2.6
  private lastFrame = -1
  private surroundings: Surroundings | null = null
  private exposure = EXPOSURE.inside

  constructor(private readonly isMobile: boolean) {
    this.raw = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', samples: isMobile ? 2 : 4 })
    // Finished like a picture for the canvas (tone curve, sRGB); its alpha carries how far out of focus every point is
    ;(this.raw as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true
    this.develop = new LensPass(this.raw.texture)
    this.dust = new Dust(isMobile ? 90 : 190)
    // Only for highlights; all diffuse light is baked
    const lamp = new THREE.DirectionalLight(new THREE.Color().setRGB(0.9, 0.95, 1), 1.1)
    lamp.position.set(-70, 250, 470)
    this.scene.add(lamp, this.outside.mesh)
  }

  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const [gltf, data] = await Promise.all([
      gltfLoader.loadAsync('/models/papan.glb'),
      fetch('/models/papan.json').then((r) => r.json() as Promise<BoardData>),
    ])
    // Another scene may already draw on the same canvas; two renderers must not take turns on it
    if (this.gone) return
    inside.tEtch.value = etch(renderer, data, this.isMobile ? 2048 : 4096)
    inside.tGrain.value = createGrain(renderer, this.isMobile ? 512 : 1024)
    inside.tLight.value = loadLight()

    const seen = <T extends THREE.Material>(m: T) => withLens(withAir(m))
    const looks = new Map<string, THREE.Material>()
    const small = new Map<string, THREE.BufferGeometry>()
    gltf.scene.updateMatrixWorld(true)
    const parts: THREE.Mesh[] = []
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) parts.push(o)
    })
    for (const o of parts) {
      const from = o.material as THREE.MeshStandardMaterial
      if (o.name.startsWith('P_')) {
        small.set(o.name, o.geometry)
        o.removeFromParent()
        continue
      }
      let look = looks.get(from.name)
      if (!look) {
        const glow = GLOW[from.name]
        if (glow) {
          const lamp = new THREE.MeshStandardMaterial({ color: '#000', roughness: 1, envMapIntensity: 0 })
          lamp.emissive.setRGB(...glow)
          look = seen(lamp)
        } else look = seen(from.name === 'S_sablon' ? printSurface(from, data.skala) : partSurface(from, data.skala))
        looks.set(from.name, look)
      }
      o.material = look
      o.matrixAutoUpdate = false
    }
    const board = createBoard(data)
    const top = createBatteryTop()
    for (const o of [board, top]) seen(o.material as THREE.MeshStandardMaterial)
    this.scene.add(gltf.scene, board, top, placeSmallParts(small, data, seen(smallSurface(data.skala))))
    const share = (part: 'above' | 'slots') => new THREE.Color(...(EVENING[part].map((v, i) => v / AFTERNOON[part][i]) as [number, number, number]))
    this.surroundings = await createSurroundings(renderer, data.skala.pano, { above: share('above'), slots: share('slots') })
    if (this.gone) return
    this.scene.environment = this.surroundings.afternoon

    // Compiled for the picture it is drawn into; compile() reads that before the first await
    renderer.setRenderTarget(this.raw)
    const compiled = renderer.compileAsync(this.scene, this.camera)
    renderer.setRenderTarget(null)
    await compiled
    this.develop.prepare(renderer)
    this.ready = true
  }

  resize(width: number, height: number) {
    this.size.set(width, height)
    this.raw.setSize(width, height)
    this.develop.resize(width, height)
  }

  /**
   * Sees the board through a display of the room: same angles, every length grown to the size of the board.
   * @param clear 0..1 the focus has gone from the display into the depth
   */
  lookThrough(window: Window3D, eye: THREE.PerspectiveCamera, clear: number) {
    const k = REACH / window.cover
    this.launch = window.speed * k
    this.copyView(eye, window.frame, FRAME, k)
    // The glass itself is this far away; from there the focus travels to the parts
    const glass = this.pose.pos.clone().sub(GLASS).dot(OUT)
    const at = ease(0.05, 1, clear)
    this.focus(1 / THREE.MathUtils.lerp(1 / glass, 1 / (glass + 72), at), THREE.MathUtils.lerp(2.4, 1, at))
    this.develop.warp.value = 0
    this.develop.film.value = 0
    this.part = this.framed(window, eye)
  }

  /** Only what lies behind a display has to be drawn while the room is still around it: pixels from the bottom left, null for everything */
  private part: THREE.Vector4 | null = null
  private framed(window: Window3D, eye: THREE.PerspectiveCamera): THREE.Vector4 | null {
    const { size } = this
    const box = new THREE.Box2()
    const at = new THREE.Vector4()
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      at.set((x * window.width) / 2, (y * window.height) / 2, 0, 1).applyMatrix4(window.frame).applyMatrix4(eye.matrixWorldInverse).applyMatrix4(eye.projectionMatrix)
      if (at.w <= 0) return null
      box.expandByPoint(new THREE.Vector2((at.x / at.w + 1) * 0.5 * size.x, (at.y / at.w + 1) * 0.5 * size.y))
    }
    // The discs of the lens reach over the edge
    box.expandByScalar(4 + (WIDEST * 1.5 * size.y) / 720)
    box.intersect(new THREE.Box2(new THREE.Vector2(), size))
    return box.isEmpty() ? new THREE.Vector4(0, 0, 1, 1) : new THREE.Vector4(box.min.x, box.min.y, box.max.x - box.min.x, box.max.y - box.min.y)
  }

  /** Looks down on the battery exactly as `eye` looks at a dial */
  lookDown(eye: THREE.PerspectiveCamera, dial: THREE.Matrix4) {
    this.copyView(eye, dial, BATTERY_FRAME, DIAL_SCALE)
    this.top = this.pose.pos.y
    this.focus(this.pose.pos.y - BATTERY.top, 1)
    this.develop.warp.value = 0
    this.develop.film.value = 0
  }

  /** Stands to `there` as `eye` stands to `here`, with every length `k` times as long */
  private copyView(eye: THREE.PerspectiveCamera, here: THREE.Matrix4, there: THREE.Matrix4, k: number) {
    eye.updateMatrixWorld()
    const m = new THREE.Matrix4()
      .copy(there)
      .multiply(new THREE.Matrix4().makeScale(k, k, k))
      .multiply(here.clone().invert())
      .multiply(eye.matrixWorld)
    const { pose } = this
    m.decompose(pose.pos, pose.turn, new THREE.Vector3())
    pose.fov = eye.fov
    if (eye.view?.enabled) pose.shift.set(eye.view.offsetX / eye.view.fullWidth, eye.view.offsetY / eye.view.fullHeight)
    else pose.shift.set(0, 0)
    this.applyPose()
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
    goal.pos.set(along(PATH, (k) => k[1][0], f, 0), along(PATH, (k) => k[1][2], f, down), -along(PATH, (k) => k[1][1], f, north, walk))
    goal.look.set(along(PATH, (k) => k[2][0], f, 0), along(PATH, (k) => k[2][2], f, down), -along(PATH, (k) => k[2][1], f, north, walk))
    const free = ease(0, 0.2, f)
    goal.pos.x += pointerX * 1.3 * free
    goal.pos.y += pointerY * 0.7 * free
    goal.m.lookAt(goal.pos, goal.look, THREE.Object3D.DEFAULT_UP)
    goal.turn.setFromRotationMatrix(goal.m)
    const bank = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), THREE.MathUtils.degToRad(along(PATH, (k) => k[4], f)))
    goal.turn.multiply(bank)
    let fov = along(PATH, (k) => k[3], f) + (isPortrait ? 15 * ease(0, 0.34, f) : 0)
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
    // The eye follows the parts just ahead, then goes past the last of them out into the daylight
    const parts = 1 / THREE.MathUtils.lerp(110, 46, ease(0.04, 0.32, f))
    const beyond = 1 / (Math.max(pose.pos.z - WALL.outer, 4) + 45)
    this.focus(1 / THREE.MathUtils.lerp(parts, beyond, ease(0.52, 0.8, f)), 1)
    this.outside.sharpen(ease(0.72, 0.88, f))
    this.develop.warp.value = Math.sin(Math.PI * THREE.MathUtils.clamp(f / 0.16, 0, 1))
    this.develop.film.value = ease(0.02, 0.2, f) * (1 - ease(0.8, 0.92, f))
  }

  /** Where the flight is halfway into the change from the wide pictures to the place itself */
  get halfwayOut(): THREE.Vector3 {
    const f = through(ENTRY.flight, (ENTRY.outside[0] + ENTRY.outside[1]) / 2)
    const walk = 0.45 * (ENTRY.flight[1] - ENTRY.flight[0])
    return new THREE.Vector3(along(PATH, (k) => k[1][0], f, 0), along(PATH, (k) => k[1][2], f, 0), -along(PATH, (k) => k[1][1], f, 0, walk))
  }

  /** Height above the board at which the way back begins, as `lookDown` left it */
  private top = 80

  /**
   * Rises from the battery and flies backwards over the board, until it looks through the glass from behind.
   * @param f 0..1 through the flight
   * @param speed at which the camera of the room goes on from the glass, metres per EXIT unit
   */
  back(f: number, window: Window3D, pointerX: number, pointerY: number, isPortrait: boolean) {
    const { pose } = this
    const speed = window.speed * (REACH / window.cover) * (EXIT.flight[1] - EXIT.flight[0])
    const free = ease(0.05, 0.25, f) * (1 - ease(0.8, 1, f))
    const height = along(WAY_BACK, (k) => k[1][2], f, 0, OUT.y * speed) + (this.top - WAY_BACK[0][1][2]) * (1 - ease(0, 0.6, f))
    pose.pos.set(
      along(WAY_BACK, (k) => k[1][0], f, 0, 0) + pointerX * 2.4 * free,
      height + pointerY * 1.4 * free,
      -along(WAY_BACK, (k) => k[1][1], f, 0, -OUT.z * speed),
    )
    const tilt = along(WAY_BACK, (k) => k[2][0], f, 0, 0)
    const heading = along(WAY_BACK, (k) => k[2][1], f, 0, 0)
    pose.turn.setFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(tilt), THREE.MathUtils.degToRad(-heading), 0, 'YXZ'))
    pose.fov = along(WAY_BACK, (k) => k[3], f, 0, 0) + (isPortrait ? 14 * (1 - ease(0.3, 0.96, f)) : 0)
    pose.shift.set(0, 0)
    this.applyPose()
    const battery = 1 / Math.max(20, pose.pos.distanceTo(CELL))
    this.focus(1 / THREE.MathUtils.lerp(battery, 1 / (REACH + 72), ease(0.3, 0.95, f)), 1)
    this.outside.sharpen(0)
    this.develop.warp.value = Math.sin(Math.PI * THREE.MathUtils.clamp((f - 0.84) / 0.16, 0, 1))
    this.develop.film.value = ease(0, 0.14, f) * (1 - ease(0.84, 0.99, f))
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

  /**
   * @param distance metres to what is sharp
   * @param open aperture, 1 for the usual one
   */
  private focus(distance: number, open: number) {
    const k = this.size.y / 720
    lens.uLens.value.set(APERTURE * open * k, 1 / distance, WIDEST * k)
  }

  /**
   * The way in is lit by the late afternoon behind the slots, the way out by the blue hour and the lamps of the room.
   * @param adapted 0..1 the eye has got used to the daylight outside
   */
  light(time: number, hour: 'afternoon' | 'evening', adapted = 0) {
    const { above, slots, outside } = hour === 'evening' ? EVENING : AFTERNOON
    inside.uAbove.value.setRGB(...above)
    inside.uSlots.value.setRGB(...slots)
    inside.uOutside.value.setRGB(...outside)
    setHour(AIR)
    if (hour === 'evening') hourOf.uAirGlow.value.setRGB(0.02, 0.03, 0.055)
    if (this.surroundings) this.scene.environment = this.surroundings[hour]
    this.exposure = THREE.MathUtils.lerp(EXPOSURE.inside, EXPOSURE.daylight, adapted)
    this.outside.glare(hour === 'evening' ? 1 : THREE.MathUtils.lerp(GLARE, 1, adapted))
    // Dust and film grain stand still for whoever asked for less motion
    this.time = calm ? 0 : time
  }
  private time = 0

  /** Draws the board and develops it through the lens, with the dust in the air over it */
  draw(renderer: THREE.WebGLRenderer, out: THREE.WebGLRenderTarget | null) {
    const { toneMapping, toneMappingExposure, autoClear } = renderer
    renderer.toneMapping = PHOTO_TONE
    renderer.toneMappingExposure = this.exposure
    const part = out && this.part
    cropTarget(this.raw, part)
    this.develop.crop(part)
    if (out) cropTarget(out, part)
    renderer.setRenderTarget(this.raw)
    renderer.render(this.scene, this.camera)
    this.develop.draw(renderer, out, this.time)
    this.dust.update(this.time, this.size.y, new THREE.Color().copy(inside.uSlots.value).multiplyScalar(0.42))
    renderer.setRenderTarget(out)
    renderer.autoClear = false
    renderer.render(this.dust.scene, this.camera)
    renderer.autoClear = autoClear
    if (out) cropTarget(out, null)
    this.part = null
    renderer.setRenderTarget(null)
    renderer.toneMapping = toneMapping
    renderer.toneMappingExposure = toneMappingExposure
  }

  /** Metres from the camera to the outer face of the wall it flies out through, negative once it is outside */
  get toDaylight(): number {
    return this.camera.position.z - WALL.outer
  }

  /** Close enough to the slot that nothing of the wall is left in the picture, or through it */
  get isOut(): boolean {
    const { camera } = this
    const ahead = camera.getWorldDirection(new THREE.Vector3())
    const wide = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * camera.aspect) + Math.abs(Math.atan2(ahead.x, -ahead.z))
    return this.toDaylight * Math.tan(Math.min(wide, 1.5)) < WALL.half - Math.abs(camera.position.x - WALL.x) - 0.2
  }

  dispose() {
    this.gone = true
    this.raw.dispose()
    this.outside.dispose()
    this.develop.dispose()
  }
}
