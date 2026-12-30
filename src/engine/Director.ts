import * as THREE from 'three'
import { passageAt } from '../film/crossings'
import { handsetVh, poolTime } from '../film/handset'
import { ENTRY, through } from '../film/entry'
import { lookAround } from './lookAround'
import { handset } from './handset'
import { tour } from './tour'
import { EXIT } from '../film/exit'
import { segmentRange, TOTAL_VH } from '../film/journey'
import { PHONES, placeSpots, spotUnder, type Spot } from '../film/spots'
import { BaburaiScene } from '../scenes/BaburaiScene'
import { BoyolaliComplexScene } from '../scenes/BoyolaliComplexScene'
import { CaveTunnelScene } from '../scenes/CaveTunnelScene'
import { CircuitScene, type Window3D } from '../scenes/CircuitScene'
import { SimpangSiagaScene } from '../scenes/SimpangSiagaScene'
import { JamGadangScene, MINUTE_HAND } from '../scenes/JamGadangScene'
import { RoomScene } from '../scenes/RoomScene'
import { POWER_ON_SECONDS } from '../scenes/room/powerOn'
import { RouteMapScene } from '../scenes/RouteMapScene'
import { Kelok9Scene } from '../scenes/Kelok9Scene'
import type { BakedWorld, WorldLoading } from '../scenes/BakedWorld'
import { ArchPass } from '../world/ArchPass'
import { SweepPass } from '../world/SweepPass'
import { CloudPass } from '../world/CloudPass'
import { PHOTO_TONE } from '../world/Hour'
import { SoftFocus } from '../world/SoftFocus'

/** Tone-mapping exposure per scene */
const EXPOSURE = { night: 1.18, morning: 1.16 }

const smooth = (a: number, b: number, v: number) => THREE.MathUtils.smoothstep(v, a, b)
/** So close to a place (share of the page) that it is wanted at once: 180 vh before it */
const NEAR = 0.07
const pause = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export class Director {
  readonly renderer: THREE.WebGLRenderer
  readonly room: RoomScene
  readonly circuit: CircuitScene
  readonly routeMap: RouteMapScene
  readonly kelok9: Kelok9Scene
  readonly waterfall: BaburaiScene
  readonly cave: CaveTunnelScene
  readonly kompleks: BoyolaliComplexScene
  readonly simpang: SimpangSiagaScene
  readonly jamGadang: JamGadangScene
  private readonly clouds = new CloudPass()
  private readonly arch = new ArchPass()
  private readonly softly = new SoftFocus()
  /** The outline of the gate, drawn over the circuit board before Boyolali is there */
  private readonly outline = new THREE.Scene()

  private readonly getProgress: () => number
  private rafId = 0
  private lastTime = 0
  private lastVh = 0
  private tourVh = 0
  private cleared = 0
  /** The place drawn last and the camera it was seen with */
  private view: { place: string; camera: THREE.PerspectiveCamera }
  private elapsed = 0
  private pointerX = 0
  private pointerY = 0
  private targetPointerX = 0
  private targetPointerY = 0
  private disposed = false

  /** Drawing resolution, lowered while a scene is too heavy for the graphics chip */
  private ratio = 1
  private ratioLimit = 1
  private frameTime = 1 / 60
  private frames = 0
  private holdUntil = Infinity
  /** Fastest frame time seen lately; a screen capped at 30 Hz never gets below its own */
  private pace = 1 / 60
  private trial: { ratio: number; before: number } | null = null

  /** Resolves once the room and the first world can be shown without popping in */
  readonly whenReady: Promise<void>
  /** Live view of the world behind the monitor glass */
  private readonly portal: THREE.WebGLRenderTarget
  /** The circuit board as the glass of the display shows it, pixel for pixel */
  private readonly inside: THREE.WebGLRenderTarget
  private readonly sweep = new SweepPass(MINUTE_HAND)
  /** Which way the words hang in front of the board, if they do */
  private wordsFor: 'entry' | 'exit' | null = null
  private readonly drawing = new THREE.Vector2()
  /** When the opening in the room plays (ms), up to the lamps; it has the processor to itself */
  private readonly opening = { from: Infinity, to: Infinity }

  constructor(canvas: HTMLCanvasElement, getProgress: () => number) {
    this.getProgress = getProgress
    const isMobile = window.innerWidth < 768

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !isMobile,
      powerPreference: 'high-performance',
      alpha: false,
    })
    this.ratio = this.ratioLimit = Math.min(window.devicePixelRatio || 1, 1.5)
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(window.innerWidth, window.innerHeight, false)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap

    // Scene 1 & Ending: Dual-Mood Developer Room (Night Opening + Morning Photo-Wall & Contact Ending)
    this.room = new RoomScene()
    this.view = { place: 'room', camera: this.room.camera }

    // The way into the first world leads through the display and over a circuit board
    this.circuit = new CircuitScene(isMobile)
    const circuitReady = this.circuit.load(this.renderer).catch((err) => console.error('Papan sirkuit gagal dimuat.', err))

    // Scene 2: from orbit down to Java and Sumatra (`routeMap`: Boyolali -> Bekasi -> Padang)
    this.routeMap = new RouteMapScene(isMobile)

    // Scene 4: natural cave behind the waterfall (`bridge`, The Stack)
    this.cave = new CaveTunnelScene(this.renderer, isMobile)

    // Scene 1b: Kompleks Kabupaten Boyolali + Gedung Lembu Sora (`worldWeb`), modelled & light-baked in Blender
    this.kompleks = new BoyolaliComplexScene(this.renderer, isMobile)
    const kompleksReady = this.kompleks.load({ turn: () => this.turn() }).catch((err) => console.error('Kompleks Boyolali gagal dimuat.', err))
    // Simpang Siaga (`worldAi`), Air Terjun Baburai (`worldRoblox`) and Jam Gadang (`boyolali`) follow in the background
    this.simpang = new SimpangSiagaScene(this.renderer, isMobile)
    this.kelok9 = new Kelok9Scene(this.renderer, isMobile)
    this.waterfall = new BaburaiScene(this.renderer, isMobile)
    this.jamGadang = new JamGadangScene(this.renderer, isMobile)
    void kompleksReady.then(() => this.afterOpening()).then(() =>
      this.loadNearestFirst([
        { world: this.simpang, at: segmentRange('worldAi').start },
        { world: { load: () => this.routeMap.load(this.renderer) }, at: segmentRange('routeMap').start },
        { world: this.kelok9, at: segmentRange('kelok9').start },
        { world: { load: (how) => this.waterfall.load(how).then(() => this.softly.prepare(this.renderer)) }, at: segmentRange('worldRoblox').start },
        { world: this.cave, at: segmentRange('bridge').start },
        { world: this.jamGadang, at: segmentRange('boyolali').start },
      ]),
    )
    const roomReady = this.room.load(this.renderer).catch((err) => console.error('Kamar gagal dimuat.', err))
    const worlds = Promise.all([kompleksReady, circuitReady])
    this.whenReady = Promise.all([roomReady, Promise.race([worlds, new Promise((r) => setTimeout(r, 9000))])]).then(() => this.warmUp())
    void this.whenReady.then(() => {
      this.opening.to = performance.now() + 6000
      this.holdUntil = performance.now() + 1500
    })
    this.portal = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', samples: isMobile ? 0 : 2 })
    // Makes three.js finish the picture exactly like it does for the canvas (tone mapping, sRGB, fog after both),
    // so the world on the glass and the world after the cut are the same pixels from the same shaders
    ;(this.portal as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true
    this.inside = new THREE.WebGLRenderTarget(1, 1, { colorSpace: THREE.SRGBColorSpace, internalFormat: 'RGBA8', depthBuffer: false })
    ;(this.inside as THREE.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true
    this.sizePortal()

    if (import.meta.env.DEV) (window as unknown as { __director?: Director }).__director = this
    window.addEventListener('resize', this.onResize)
    window.addEventListener('pointermove', this.onPointerMove, { passive: true })
  }

  /** Resolves once the opening has played, or right away for a visitor who starts further down the page */
  private async afterOpening() {
    while (!this.disposed && this.getProgress() < 0.004 && performance.now() < this.opening.to) await pause(150)
  }

  /** Holds a heavy step back while the opening plays */
  private async turn() {
    while (performance.now() > this.opening.from && performance.now() < this.opening.to) await pause(150)
  }

  /** One download at a time, always the place closest to where the visitor is */
  private async loadNearestFirst(queue: { world: { load(how?: WorldLoading): Promise<void> }; at: number }[]) {
    while (queue.length && !this.disposed) {
      const p = this.getProgress()
      queue.sort((a, b) => Math.abs(a.at - p) - Math.abs(b.at - p))
      const next = queue.shift()!
      await next.world.load({ gently: () => this.getProgress() < next.at - NEAR }).catch((err) => console.error(`${next.world.constructor.name} gagal dimuat.`, err))
    }
  }

  private readonly onResize = () => {
    const w = window.innerWidth
    const h = window.innerHeight
    this.ratioLimit = Math.min(window.devicePixelRatio || 1, 1.5)
    this.ratio = Math.min(this.ratio, this.ratioLimit)
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h, false)
    for (const cam of [
      this.room.camera,
      this.routeMap.camera,
      this.kelok9.camera,
      this.waterfall.camera,
      this.cave.camera,
      this.kompleks.camera,
      this.simpang.camera,
      this.jamGadang.camera,
    ]) {
      cam.aspect = w / Math.max(1, h)
      cam.updateProjectionMatrix()
    }
    this.sizePortal()
  }

  /** Keeps the scroll smooth: sharpness gives way first, and comes back once there is time to spare */
  private balance(dt: number, now: number) {
    // A tab that was hidden or a download being unpacked says nothing about the graphics chip
    if (dt > 0.2 || now < this.holdUntil) return
    this.frameTime += (dt - this.frameTime) * 0.08
    if (++this.frames < 45) return
    this.pace = Math.min(this.pace, this.frameTime)
    const time = this.frameTime
    if (this.trial) {
      const { ratio, before } = this.trial
      this.trial = null
      if (time > before * 0.93) {
        // Fewer pixels changed nothing: the display itself runs at this pace, or the processor sets it
        this.pace = time
        this.setRatio(ratio, now + 3000)
        return
      }
    }
    if (time > Math.max(1 / 42, this.pace * 1.3) && this.ratio > 0.7) {
      this.trial = { ratio: this.ratio, before: time }
      this.setRatio(Math.max(0.7, this.ratio * 0.82), now + 300)
    } else if (time < Math.max(1 / 56, this.pace * 1.06) && this.ratio < this.ratioLimit) {
      this.setRatio(Math.min(this.ratioLimit, this.ratio * 1.12), now + 3500)
    }
  }

  private setRatio(ratio: number, holdUntil: number) {
    this.ratio = ratio
    this.holdUntil = holdUntil
    this.frames = 0
    this.renderer.setPixelRatio(ratio)
    this.renderer.setSize(window.innerWidth, window.innerHeight, false)
    this.sizePortal()
  }

  private sizePortal() {
    this.renderer.getDrawingBufferSize(this.drawing)
    const k = Math.min(1, 1600 / Math.max(this.drawing.x, this.drawing.y))
    this.portal.setSize(Math.round(this.drawing.x * k), Math.round(this.drawing.y * k))
    this.inside.setSize(this.drawing.x, this.drawing.y)
    this.circuit.resize(this.drawing.x, this.drawing.y)
    this.wordsFor = null
  }

  /** The thing at a point of the window that can be clicked */
  spotAt(x: number, y: number): Spot | null {
    if (handset.near > 0.9) return PHONES[this.waterfall.stage.phoneAt(x, y)] ?? null
    return lookAround.free > 0.5 && !tour.current ? spotUnder(this.view.place, this.view.camera, this.lastVh, x, y) : null
  }

  toggleLamp() {
    this.room.toggleLamp()
  }

  startIntro() {
    this.room.startIntro()
    this.opening.from = performance.now()
    this.opening.to = this.opening.from + 2000
    this.holdUntil = this.opening.from + POWER_ON_SECONDS * 1000
  }

  /** Compiles the shaders of the whole way in while the loader still covers the canvas */
  private warmUp() {
    if (this.disposed) return
    const upright = window.innerWidth <= window.innerHeight
    for (const vh of [ENTRY.clear[1], ENTRY.arch[1], 0]) this.enter(vh, 1, upright)
    if (this.kompleks.ready) this.draw(this.kompleks)
  }

  /** From the desk through the glass, over the circuit board and out of the arch of the gate into Boyolali */
  private enter(vh: number, dt: number, isPortrait: boolean) {
    const { room, circuit, kompleks, renderer, elapsed, pointerX, pointerY } = this
    const flight = through(ENTRY.flight, vh)
    const clear = through(ENTRY.clear, vh)
    const start = segmentRange('worldWeb')
    const outside = vh > ENTRY.arch[0] && kompleks.ready
    if (outside) kompleks.update((vh / TOTAL_VH - start.start) / (start.end - start.start), elapsed, dt, pointerX, pointerY, isPortrait)

    const inside = clear > 0 && circuit.ready
    room.screen.finish(false)
    if (inside) {
      this.hangWords('entry', room.window)
      circuit.update(
        elapsed,
        smooth(0.4, 0.8, clear),
        smooth(0, 1, through(ENTRY.spread, vh)),
        through([ENTRY.flight[0] - 8, ENTRY.flight[0] + 30], vh),
        smooth(0.08, 0.7, flight),
      )
    }
    if (!inside) this.wordsFor = null

    if (flight <= 0) {
      room.update(vh, elapsed, dt, pointerX, pointerY, isPortrait, inside ? this.inside.texture : null, this.drawing)
      if (inside) {
        circuit.lookThrough(room.window, room.camera)
        circuit.draw(renderer, this.inside)
      }
      renderer.toneMappingExposure = EXPOSURE.night
      renderer.render(room.scene, room.camera)
      return
    }
    if (!circuit.ready) {
      // The board has not arrived yet: straight on to the gate
      if (!outside) kompleks.update(0, elapsed, dt, pointerX, pointerY, isPortrait)
      this.draw(kompleks)
      return
    }

    circuit.fly(flight, elapsed, dt, pointerX, pointerY, isPortrait, outside ? kompleks.camera : null)
    const arrival = through(ENTRY.arrival, vh)
    if (outside) {
      kompleks.viewFrom(circuit.camera, elapsed)
      this.renderPortal(kompleks)
    }
    circuit.draw(renderer, null)
    if (!outside) return
    const drawing = kompleks.firstDrawing
    if (drawing && !this.outline.children.length) this.outline.add(new THREE.LineSegments(drawing.geometry, drawing.material))
    for (const o of this.outline.children) o.frustumCulled = false
    const { autoClear } = renderer
    renderer.autoClear = false
    renderer.render(this.outline, circuit.camera)
    renderer.autoClear = autoClear
    this.arch.draw(
      renderer,
      this.portal.texture,
      circuit.camera,
      smooth(0, 0.5, through(ENTRY.arch, vh)),
      1 - smooth(ENTRY.arrival[0] - 4, ENTRY.arrival[0] + 10, vh),
      52 * Math.pow(arrival, 2.4),
      smooth(0, 0.12, arrival) * (1 - smooth(0.7, 1, arrival)),
    )
  }

  /** Hands the words on the display over to the ones that fly, once each way */
  private hangWords(way: 'entry' | 'exit', window: Window3D) {
    if (this.wordsFor === way) return
    this.wordsFor = way
    const { screen } = this.room
    screen.finish(way === 'exit')
    // Also after a jump along the page the command has been typed and answered by now
    screen.update(0, 1)
    this.circuit.takeWords(screen.texture, screen.words(), window)
  }

  /** The dial of the clock and, behind its minute hand, the battery on the circuit board */
  private changeClock(vh: number, scale: number) {
    const { circuit, jamGadang, renderer } = this
    circuit.lookDown(jamGadang.camera, jamGadang.dial)
    circuit.update(this.elapsed, 0, 1, 1, 0.5)
    circuit.draw(renderer, this.inside)
    this.sweep.draw(renderer, this.inside.texture, this.drawing, scale * (this.drawing.y / window.innerHeight), jamGadang.minuteAngle, through(EXIT.sweep, vh))
  }

  /** Up from the battery, backwards over the board and through the glass, and back to the desk */
  private leave(vh: number, dt: number, isPortrait: boolean) {
    const { room, circuit, renderer, elapsed, pointerX, pointerY } = this
    const inside = circuit.ready && vh < EXIT.close[1]
    if (inside) {
      this.hangWords('exit', room.wayBack(isPortrait))
      circuit.update(
        elapsed,
        smooth(0.4, 0.8, 1 - through(EXIT.close, vh)),
        1 - smooth(0, 1, through(EXIT.gather, vh)),
        1 - through(EXIT.words, vh),
        0.5 * (1 - through(EXIT.flight, vh)),
      )
    } else {
      this.wordsFor = null
      room.screen.finish(true)
    }

    if (inside && vh < EXIT.flight[1]) {
      circuit.back(through(EXIT.flight, vh), room.wayBack(isPortrait), pointerX, pointerY, isPortrait)
      circuit.draw(renderer, null)
      return
    }
    room.updateEnding(Math.max(vh, EXIT.desk[0]), elapsed, dt, pointerX, pointerY, isPortrait, inside ? this.inside.texture : null, this.drawing)
    if (inside) {
      circuit.lookThrough(room.wayBack(isPortrait), room.camera)
      circuit.draw(renderer, this.inside)
    }
    renderer.toneMappingExposure = EXPOSURE.morning
    renderer.render(room.scene, room.camera)
  }

  /** Where the camera has to meet another one exactly, or goes through a glass, nobody may turn it */
  private roomToLook(vh: number): number {
    const inRoom = 1 - smooth(ENTRY.dive[0] - 46, ENTRY.dive[0] - 6, vh)
    const outside = smooth(ENTRY.arrival[1], ENTRY.arrival[1] + 14, vh) * (1 - smooth(EXIT.approach[0] - 12, EXIT.approach[0] + 6, vh))
    return Math.max(inRoom, outside, smooth(EXIT.desk[1] - 6, EXIT.desk[1] + 8, vh))
  }

  /** Draws a world into the texture behind the display glass */
  private renderPortal(world: BakedWorld) {
    this.renderer.setRenderTarget(this.portal)
    this.draw(world)
    this.renderer.setRenderTarget(null)
  }

  /** The outdoor places are exposed and developed like photographs; everything else keeps the film curve */
  private draw(world: BakedWorld, brighter = 1) {
    world.beforeDraw(this.renderer)
    this.renderer.toneMapping = PHOTO_TONE
    this.renderer.toneMappingExposure = world.exposure * brighter
    this.renderer.render(world.scene, world.camera)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
  }

  /** The falls behind the phone lie out of focus once the camera has come close to it */
  private drawPool() {
    const { waterfall, renderer } = this
    const { stage } = waterfall
    if (!stage.visible) return this.draw(waterfall)
    renderer.getDrawingBufferSize(this.drawing)
    this.softly.draw(renderer, () => this.draw(waterfall), stage.blur * this.drawing.y)
    stage.draw(waterfall.exposure)
  }

  private readonly onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || lookAround.held) return
    this.targetPointerX = (e.clientX / window.innerWidth - 0.5) * 2
    this.targetPointerY = -(e.clientY / window.innerHeight - 0.5) * 2
  }

  start() {
    this.lastTime = performance.now()
    const kompleksRange = segmentRange('worldWeb')
    const simpangRange = segmentRange('worldAi')
    const mapRange = segmentRange('routeMap')
    const kelokRange = segmentRange('kelok9')
    const fallsRange = segmentRange('worldRoblox')
    const phoneRange = segmentRange('allProjects')
    const fallsVh = (fallsRange.end - fallsRange.start) * TOTAL_VH
    const caveRange = segmentRange('bridge')
    const jamRange = segmentRange('boyolali')

    const loop = (now: number) => {
      if (this.disposed) return
      this.rafId = requestAnimationFrame(loop)

      this.balance((now - this.lastTime) / 1000, now)
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000))
      this.lastTime = now
      this.elapsed += dt

      const damp = 1 - Math.exp(-dt * 4)
      this.pointerX += (this.targetPointerX - this.pointerX) * damp
      this.pointerY += (this.targetPointerY - this.pointerY) * damp

      const p = this.getProgress()
      const vh = p * TOTAL_VH
      const passage = passageAt(p)
      lookAround.update(dt, Math.abs(vh - this.lastVh), this.roomToLook(vh) * (1 - (passage?.amount ?? 0)) * (1 - Math.min(1, handset.near * 4)))
      this.lastVh = vh
      // Whoever drags the scroll bar away from a building has had enough of it
      if (!tour.current) this.tourVh = vh
      else if (Math.abs(vh - this.tourVh) > 8) tour.close()
      show(p, dt, window.innerWidth <= window.innerHeight)
      placeSpots(this.view.place, this.view.camera, vh, lookAround.free > 0.5)
      // The cloud between two places clears for a building that is being explained
      this.cleared = THREE.MathUtils.clamp(this.cleared + (tour.current ? dt : -dt) / 0.9, 0, 1)
      const cloud = (passage?.amount ?? 0) * (1 - this.cleared)
      if (passage && cloud > 0) {
        const { before, after, fall } = passage.crossing
        this.clouds.draw(this.renderer, cloud, passage.passed, before, after, this.elapsed, fall)
      }
    }

    /** Draws the place the visitor is in */
    const show = (p: number, dt: number, isPortrait: boolean) => {
      // 1. The room at night, the way into the computer and out of it (`hero`, `portalIn`, first metres of `worldWeb`)
      const vh = p * TOTAL_VH
      if (vh < ENTRY.arrival[1]) {
        this.enter(vh, dt, isPortrait)
        this.view = { place: 'room', camera: this.room.camera }
        return
      }

      // 1b. Kompleks Kabupaten Boyolali; a place still downloading shows its sky
      if (p >= kompleksRange.start && p < kompleksRange.end) {
        const t = (p - kompleksRange.start) / Math.max(1e-5, kompleksRange.end - kompleksRange.start)
        this.kompleks.update(t, this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
        this.draw(this.kompleks)
        this.view = { place: 'kompleks', camera: this.kompleks.camera }
        return
      }

      // 1c. Simpang Siaga, Boyolali
      if (p >= simpangRange.start && p < simpangRange.end) {
        const t = (p - simpangRange.start) / Math.max(1e-5, simpangRange.end - simpangRange.start)
        this.simpang.update(t, this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
        this.draw(this.simpang)
        this.view = { place: 'simpang', camera: this.simpang.camera }
        return
      }

      // 2. Animated 3D World Map Zooming into Indonesia (`routeMap`: Boyolali -> Bekasi -> Padang)
      if (p >= mapRange.start && p < mapRange.end) {
        const mapT = (p - mapRange.start) / Math.max(1e-5, mapRange.end - mapRange.start)
        this.renderer.toneMappingExposure = 1
        this.routeMap.update(mapT, this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
        this.renderer.render(this.routeMap.scene, this.routeMap.camera)
        this.view = { place: 'routeMap', camera: this.routeMap.camera }
        return
      }

      // 3. Air Terjun Baburai: drone descent, the phone at the pool, then through the falls (`worldRoblox`, `allProjects`)
      if (p >= fallsRange.start && p < phoneRange.end) {
        const { waterfall } = this
        waterfall.walked = handsetVh(p)
        waterfall.update(poolTime(waterfall.walked, fallsVh), this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
        this.drawPool()
        this.view = { place: 'waterfall', camera: waterfall.camera }
        return
      }

      // 4. The cave behind the waterfall (`bridge`, The Stack)
      if (p >= caveRange.start && p < caveRange.end) {
        const t = (p - caveRange.start) / Math.max(1e-5, caveRange.end - caveRange.start)
        this.renderer.toneMappingExposure = 1.08
        this.cave.update(t, this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
        this.renderer.render(this.cave.scene, this.cave.camera)
        this.view = { place: 'cave', camera: this.cave.camera }
        return
      }

      // 5. Jam Gadang, Bukittinggi
      if (p >= jamRange.start && vh < EXIT.sweep[1]) {
        const t = Math.min(1, (p - jamRange.start) / Math.max(1e-5, jamRange.end - jamRange.start))
        const turn = this.circuit.ready ? through(EXIT.sweep, vh) : 0
        this.jamGadang.update(t, this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
        const scale = this.jamGadang.approach(through(EXIT.approach, vh), turn, this.elapsed)
        // Eyes used to the cave need a moment outside
        this.draw(this.jamGadang, 1 + 0.9 * Math.pow(Math.max(0, 1 - t / 0.076), 2))
        if (turn > 0) this.changeClock(vh, scale)
        this.view = { place: 'jamGadang', camera: this.jamGadang.camera }
        return
      }

      // 6. Out of the computer and along the photo wall (`roomAbout` + `contact`)
      if (vh >= EXIT.sweep[1]) {
        this.leave(vh, dt, isPortrait)
        this.view = { place: 'room', camera: this.room.camera }
        return
      }

      // 7. Kelok 9
      const t = THREE.MathUtils.clamp((p - kelokRange.start) / Math.max(1e-5, kelokRange.end - kelokRange.start), 0, 1)
      this.kelok9.update(t, this.elapsed, dt, this.pointerX, this.pointerY, isPortrait)
      this.draw(this.kelok9)
      this.view = { place: 'kelok9', camera: this.kelok9.camera }
    }
    this.rafId = requestAnimationFrame(loop)
  }

  dispose() {
    this.disposed = true
    this.portal.dispose()
    this.inside.dispose()
    this.circuit.dispose()
    this.arch.dispose()
    this.sweep.dispose()
    cancelAnimationFrame(this.rafId)
    window.removeEventListener('resize', this.onResize)
    window.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.dispose()
  }
}
