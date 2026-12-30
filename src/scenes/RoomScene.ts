import * as THREE from 'three'
import { lookAround, type LookPlace } from '../engine/lookAround'
import { getMaterials } from '../engine/materials'
import { ENTRY, through } from '../film/entry'
import { EXIT } from '../film/exit'
import { musicBus } from '../film/journey'
import { createCanvasTexture } from '../islands/kit'
import { gltfLoader, photoTexture } from '../world/PhotoAssets'
import type { Window3D } from './CircuitScene'
import { visitorDevice, type Device } from './room/device'
import { KEYBOARD } from './room/keyboard'
import { MUG } from './room/layout'
import { POWER_ON_SECONDS, powerAt, switchedAt } from './room/powerOn'
import { bindBakedRoomMaterial, deskLights, pictureLights, roomSurface, type RoomBake, type SpillUniforms } from './room/roomMaterials'
import { ScreenGate } from './room/ScreenGate'
import { TypingScreen } from './room/TypingScreen'
import { WallGallery } from './room/WallGallery'

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

const BAKED = '/textures/kamar'
/** Meshes with their own lightmap; every other mesh carries its light per vertex */
const LIGHTMAPPED = ['dinding', 'cangkang', 'perabot']
/** Mesh name of each display's glass */
const DISPLAYS: Record<string, Device> = { layar_monitor: 'monitor', layar_laptop: 'laptop', layar_hp: 'phone' }
const DIVE_FOV = 34
const INTRO_SECONDS = 3.4
/** How much the camera gathers speed on its way to the glass; 1 would be steady */
const RUSH = 2.6
/** Where along the ending each picture light comes on, as the camera gets there from the desk, and where all three are dimmed */
const LIGHT_AT = { certificate: 0.262, polaroids: 0.232, portrait: 0.2 }
const DIM_AT = 0.78

/** From the desk as far as the windows and the photo wall, from the pictures as far as the windows; behind that the walls are bare */
const AT_DESK: LookPlace = { left: 105, right: 105, up: 45, down: 50 }
const AT_WALL: LookPlace = { left: 34, right: 135, up: 45, down: 50 }

interface Shot {
  pos: THREE.Vector3
  look: THREE.Vector3
}

/**
 * Ael's room at night, modelled in Blender and lit with Cycles. For the ending the picture lights on the photo wall come on.
 * The PC types by itself; scrolling runs a command, and the way leads through the glass of the display into the computer
 * and, at the end of the journey, back out of it. Each visitor enters through their own kind of display: monitor, laptop (tablets) or phone.
 */
export class RoomScene {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  ready = false

  private readonly typing = new TypingScreen('monitor')
  private readonly laptop = new TypingScreen('laptop')
  private readonly phone = new TypingScreen('phone')
  private readonly gates: Record<Device, ScreenGate> = {
    monitor: new ScreenGate(this.typing),
    laptop: new ScreenGate(this.laptop),
    phone: new ScreenGate(this.phone),
  }
  private device: Device = visitorDevice()
  private readonly gallery = new WallGallery()
  private readonly keys: SpillUniforms = { uKeyDown: { value: new Float32Array(96) } }
  private readonly keyIndex = new Map<string, number>()

  private readonly halos: { sprite: THREE.Sprite; opacity: number }[] = []
  /** What shines by itself, and which of the desk lights it belongs to */
  private readonly shining: { mat: THREE.MeshBasicMaterial; full: THREE.Color; lamp: 0 | 1 | 2 }[] = []
  private readonly baked: THREE.MeshStandardMaterial[] = []
  private readonly steam: THREE.Mesh[] = []
  private readonly dust: THREE.Points
  private readonly dustUniforms = { uTime: { value: 0 }, uLight: { value: new THREE.Color('#5d86d8').multiplyScalar(0.35) } }
  private gramoVinyl: THREE.Object3D | null = null
  private gramoArm: THREE.Object3D | null = null

  private intro = 1
  /** Seconds since the room began to come on */
  private since = Infinity
  private lastEnding = -1
  private lampOn = true
  /** Seconds since the lamp was last switched */
  private lampSince = Infinity
  /** Metres per ENTRY unit at which the camera goes through the glass */
  private speed = 0.045
  private readonly curPos = new THREE.Vector3(-0.55, 1.36, 2.45)
  private readonly curLook = new THREE.Vector3(0.72, 1.1, 0.35)
  private readonly targetPos = new THREE.Vector3()
  private readonly targetLook = new THREE.Vector3()

  constructor() {
    this.scene.background = new THREE.Color('#04070f')
    this.camera = new THREE.PerspectiveCamera(39, window.innerWidth / window.innerHeight, 0.03, 30)

    const steamMat = new THREE.MeshBasicMaterial({
      map: getMaterials().mistPuff,
      color: '#c9d8f2',
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
    })
    for (let i = 0; i < 5; i++) {
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.13), steamMat)
      this.steam.push(puff)
      this.scene.add(puff)
    }

    this.dust = this.createDust()
    this.scene.add(this.dust)

    KEYBOARD.forEach(([label], i) => {
      if (label) this.keyIndex.set(label, i)
    })
    this.typing.onKey = (label) => {
      const i = this.keyIndex.get(label)
      if (i !== undefined) this.keys.uKeyDown.value[i] = 1
    }
  }

  /** Loads the model, then captures what the desk and the photo wall reflect */
  async load(renderer: THREE.WebGLRenderer) {
    const gltf = await gltfLoader.loadAsync('/models/kamar.glb')
    const pending: THREE.Texture[] = []
    const lightmap = (name: string, lamps: 'malam' | 'galeri' | 'bulan' | 'lampu') => {
      const t = photoTexture(`${BAKED}/cahaya_${name}_${lamps}.webp`, true, false, 4)
      t.channel = 1
      pending.push(t)
      return t
    }

    const meshes: THREE.Mesh[] = []
    gltf.scene.updateMatrixWorld(true)
    gltf.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) meshes.push(o)
    })
    const partOf = (mesh: THREE.Object3D) => {
      // meshes with several materials arrive as children of a group carrying the Blender name
      let o: THREE.Object3D | null = mesh
      while (o && o.parent && o.parent !== gltf.scene && o.parent.type !== 'Scene') o = o.parent
      return o?.name ?? mesh.name
    }
    const lights = Object.fromEntries(
      LIGHTMAPPED.map((n) => [
        n,
        { kind: 'map' as const, night: lightmap(n, 'malam'), gallery: lightmap(n, 'galeri'), moon: lightmap(n, 'bulan'), desk: lightmap(n, 'lampu') },
      ]),
    )

    for (const mesh of meshes) {
      const part = partOf(mesh)
      const matName = ((mesh.material as THREE.Material).name || '').replace(/^K_/, '')

      const display = DISPLAYS[part]
      if (display) {
        this.gates[display].attach(mesh, this.scene)
        continue
      }
      if (this.gallery.take(part, matName, mesh, this.scene)) continue
      if (part === 'nyala') {
        mesh.material = this.shine('#ffd9a6', 2.6, 0)
        continue
      }
      if (part === 'nyala_pc') {
        mesh.material = this.shine('#2f74ff', 1.7, 2)
        continue
      }
      if (matName.endsWith('_Glass')) {
        const glass = new THREE.MeshStandardMaterial({
          name: 'kaca',
          color: '#0a1020',
          roughness: 0.04,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
        })
        mesh.material = glass
        mesh.renderOrder = 2
        this.baked.push(glass)
        continue
      }
      if (matName === 'desk_lamp_arm_01_light') {
        mesh.material = this.shine('#ffe0b0', 5, 1)
        this.addHalo(mesh, 0.62, '#ffb566', 0.75)
        continue
      }

      const mat = roomSurface(matName)
      if (part === 'kain') mat.side = THREE.DoubleSide
      const bake: RoomBake = LIGHTMAPPED.includes(part) ? lights[part] : { kind: 'vertex' }
      if (part === 'papan_tik') {
        mat.map = this.legendTexture()
        mat.color.setRGB(0.2, 0.21, 0.24)
        mat.roughness = 0.55
        bindBakedRoomMaterial(mat, bake, this.keys)
      } else {
        bindBakedRoomMaterial(mat, bake)
      }
      mesh.material = mat
      if (part === 'perabot' && matName === 'kuningan') {
        // Mostly the horn of the gramophone, under the photo wall. The small bright lamps above it are not in what it
        // reflects, so their broad sheen on the brushed brass comes from the baked light instead
        mat.metalness = 0.62
        mat.color.setRGB(0.95, 0.62, 0.24)
        this.gallery.reflect(mat, 0.7, 1.7)
      } else this.baked.push(mat)
      if (part === 'gramo_vinyl') this.gramoVinyl = mesh.parent?.name === 'gramo_vinyl' ? mesh.parent : mesh
      if (part === 'gramo_arm') this.gramoArm = mesh.parent?.name === 'gramo_arm' ? mesh.parent : mesh
    }
    this.buildOutside()

    // The programs are compiled side by side, before anything waits for one of them: first those that draw the
    // reflections, then, with the reflections in place, those for the picture
    const elsewhere = new THREE.WebGLRenderTarget(1, 1)
    renderer.setRenderTarget(elsewhere)
    const compiled = renderer.compileAsync(gltf.scene, this.camera, this.scene)
    renderer.setRenderTarget(null)
    await Promise.all([compiled, ...pending.map((t) => waitForImage(t))])
    elsewhere.dispose()
    this.scene.add(gltf.scene)
    this.captureReflections(renderer)
    this.scene.remove(gltf.scene)
    await renderer.compileAsync(gltf.scene, this.camera, this.scene)
    this.scene.add(gltf.scene)
    this.ready = true
  }

  /** A surface that shines by itself, `strength` times as bright as its colour, together with one of the desk lights */
  private shine(color: string, strength: number, lamp: 0 | 1 | 2) {
    const mat = new THREE.MeshBasicMaterial({ color })
    mat.color.multiplyScalar(strength)
    this.shining.push({ mat, full: mat.color.clone(), lamp })
    return mat
  }

  /** Soft bloom around a lamp, so it reads as switched on */
  private addHalo(source: THREE.Mesh, size: number, color: string, opacity: number) {
    const map = createCanvasTexture(128, 128, (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2)
      g.addColorStop(0, 'rgba(255,255,255,1)')
      g.addColorStop(0.18, 'rgba(255,255,255,0.42)')
      g.addColorStop(0.5, 'rgba(255,255,255,0.09)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    })
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    new THREE.Box3().setFromObject(source).getCenter(sprite.position)
    sprite.scale.setScalar(size)
    this.halos.push({ sprite, opacity })
    this.scene.add(sprite)
  }

  private buildOutside() {
    const backdrop = new THREE.MeshBasicMaterial({ map: photoTexture(`${BAKED}/latar_malam.webp`, true, false) })
    backdrop.color.setScalar(1.1)
    const geo = new THREE.PlaneGeometry(11, 5.5)
    // Shared photo textures count v from the top
    const uv = geo.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const view = new THREE.Mesh(geo, backdrop)
    view.rotation.y = -Math.PI / 2
    view.position.set(5.4, 1.75, 0.1)
    this.scene.add(view)
  }

  private captureReflections(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const hidden = [this.dust, ...this.steam, ...this.halos.map((h) => h.sprite)].filter((o) => o.visible)
    const seenFrom = (x: number, y: number, z: number, lamps: number) => {
      pictureLights.value.setScalar(lamps)
      this.gallery.update()
      return pmrem.fromScene(this.scene, 0, 0.05, 20, { size: 128, position: new THREE.Vector3(x, y, z) }).texture
    }
    hidden.forEach((o) => (o.visible = false))
    const desk = seenFrom(0.55, 1.15, 1.0, 0)
    const wall = seenFrom(-2.3, 1.55, 0.95, 1)
    hidden.forEach((o) => (o.visible = true))
    pmrem.dispose()

    for (const mat of this.baked) {
      mat.envMap = desk
      mat.envMapIntensity = 1.15
    }
    this.gallery.setReflections(wall)
    pictureLights.value.setScalar(0)
    this.gallery.update()
  }

  /** Brings the picture lights to where they belong at `t` of the ending; without `t` they are out */
  private switchPictureLights(dt: number, t = 0) {
    const v = pictureLights.value
    ;[LIGHT_AT.certificate, LIGHT_AT.polaroids, LIGHT_AT.portrait].forEach((at, i) => {
      const goal = t < at ? 0 : t > DIM_AT ? 0.35 : 1
      const now = v.getComponent(i)
      v.setComponent(i, Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * (1 - Math.exp(-dt * 4.5)))
    })
    this.gallery.update()
  }

  private legendTexture() {
    const tex = createCanvasTexture(1024, 512, (ctx, w, h) => {
      ctx.fillStyle = '#808080'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      KEYBOARD.forEach(([label, width], i) => {
        const names: Record<string, string> = {
          space: '', back: '⌫', enter: '⏎', shift: '⇧', shift2: '⇧', ctrl2: 'ctrl', win: '◆', left: '‹', down: '›', up: '⌃', caps: 'caps',
        }
        const text = names[label] ?? label
        ctx.save()
        ctx.translate(((i % 16) + 0.5) * 64, (Math.floor(i / 16) + 0.5) * 64)
        ctx.scale(1 / Math.max(1, width), 1)
        ctx.font = `600 ${text.length > 1 ? 19 : 30}px "Plus Jakarta Sans", sans-serif`
        ctx.fillText(text.length === 1 ? text.toUpperCase() : text, 0, 1)
        ctx.restore()
      })
    })
    tex.flipY = false
    tex.anisotropy = 8
    return tex
  }

  /** Slow motes, visible only where the window light passes */
  private createDust() {
    const n = 70
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) pos.set([-1.4 + Math.random() * 3.1, 0.7 + Math.random() * 1.6, 0.2 + Math.random() * 1.6], i * 3)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.ShaderMaterial({
      uniforms: this.dustUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vA;
        void main() {
          vec3 p = position;
          float s = fract(position.x * 7.13 + position.z * 3.7) * 6.28;
          p += vec3(sin(uTime * 0.11 + s) * 0.12, sin(uTime * 0.07 + s * 2.0) * 0.10, cos(uTime * 0.09 + s) * 0.08);
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(7.0 / -mv.z, 1.5, 5.0);
          vA = 0.35 + 0.3 * sin(uTime * 0.6 + s * 5.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight;
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uLight * a * a * vA, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const pts = new THREE.Points(geo, mat)
    pts.frustumCulled = false
    return pts
  }

  /** Starts the slow push forward into the dark room, once the blind opens; the lamps come on one after the other */
  startIntro() {
    this.intro = 0
    this.since = 0
    this.powerOn(0)
    this.device = visitorDevice()
    this.screen.restart(1.15)
  }

  /** Switches the desk lamp by hand, once the room has come on */
  toggleLamp() {
    if (this.since !== Infinity) return
    this.lampOn = !this.lampOn
    this.lampSince = 0
  }

  private powerOn(dt: number) {
    if (this.since !== Infinity) {
      this.since += dt
      const [shelf, lamp, displays] = this.since < POWER_ON_SECONDS ? powerAt(this.since) : [1, 1, 1]
      if (this.since >= POWER_ON_SECONDS) this.since = Infinity
      this.shineBy(shelf, lamp, displays)
    } else if (this.lampSince !== Infinity) {
      this.lampSince += dt
      const level = switchedAt(this.lampSince)
      this.shineBy(1, this.lampOn ? level : 1 - Math.min(1, this.lampSince / 0.14), 1)
      if (level >= 1) this.lampSince = Infinity
    }
  }

  /** How bright strip, lamp and displays are, and all that hangs on it */
  private shineBy(shelf: number, lamp: number, displays: number) {
    const v = deskLights.value.set(shelf, lamp, displays)
    for (const s of this.shining) s.mat.color.copy(s.full).multiplyScalar(0.003 + 0.997 * v.getComponent(s.lamp))
    for (const h of this.halos) h.sprite.material.opacity = h.opacity * lamp
    for (const g of Object.values(this.gates)) g.setPower(displays)
    // In the dark there is little for a polished surface to mirror
    const seen = 0.22 + 0.78 * (0.4 * shelf + 0.4 * lamp + 0.2 * displays)
    for (const m of this.baked) m.envMapIntensity = 1.15 * seen
  }

  private get aspect() {
    return window.innerWidth / Math.max(1, window.innerHeight)
  }

  private animateDetails(time: number, dt: number, command: number) {
    this.typing.update(dt, this.device === 'monitor' ? command : 0)
    this.phone.update(dt, this.device === 'phone' ? command : 0)
    if (this.device !== 'phone') this.laptop.update(dt, this.device === 'laptop' ? command : 0)
    const down = this.keys.uKeyDown.value
    const release = Math.exp(-dt * 13)
    for (let i = 0; i < down.length; i++) down[i] *= release

    this.steam.forEach((p, i) => {
      const c = (time * 0.2 + i / this.steam.length) % 1
      p.position.set(
        MUG.x + Math.sin(time * 0.9 + i * 1.7) * 0.02 * c,
        MUG.y + 0.03 + c * 0.2,
        MUG.z + Math.cos(time * 0.8 + i) * 0.012 * c,
      )
      p.quaternion.copy(this.camera.quaternion)
      p.scale.setScalar((0.45 + c * 0.9) * Math.sin(Math.PI * Math.min(1, c * 1.02)))
    })
    this.dustUniforms.uTime.value = time

    const playing = musicBus.get().playing
    if (this.gramoVinyl && playing) this.gramoVinyl.rotation.y -= dt * 3.4
    if (this.gramoArm) {
      const target = playing ? 0.42 : 0
      this.gramoArm.rotation.y += (target - this.gramoArm.rotation.y) * Math.min(1, dt * 4)
    }
  }

  private place(shot: Shot, fov: number, shiftX: number, shiftY: number, look = AT_DESK) {
    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.position.copy(shot.pos)
    this.camera.lookAt(shot.look)
    this.camera.aspect = w / Math.max(1, h)
    this.camera.fov = fov
    this.camera.setViewOffset(w, h, w * shiftX, h * shiftY, w, h)
    this.camera.updateProjectionMatrix()
    lookAround.apply(this.camera, look)
  }

  /** Desk seen from the reading position; phones and tablets stand close to their own display */
  private heroShot(isPortrait: boolean): Shot {
    if (this.device === 'phone') return { pos: new THREE.Vector3(0.3, 0.955, 1.2), look: new THREE.Vector3(0.345, 0.755, 0.58) }
    if (this.device === 'laptop') {
      const { center } = this.gates.laptop
      const pos = this.gates.laptop.axis(isPortrait ? 0.98 : 1.12)
      return isPortrait
        ? { pos: pos.add(new THREE.Vector3(-0.04, 0.03, 0)), look: center.clone().add(new THREE.Vector3(-0.05, -0.07, 0)) }
        : { pos: pos.add(new THREE.Vector3(-0.1, 0.04, 0)), look: center.clone().add(new THREE.Vector3(-0.16, -0.03, 0)) }
    }
    return { pos: new THREE.Vector3(-0.55, 1.36, 2.45), look: new THREE.Vector3(0.72, 1.08, 0.35) }
  }

  /** The display the visitor goes through, as the circuit board behind it needs it */
  get window(): Window3D {
    return this.gates[this.device].window(DIVE_FOV, this.aspect, this.speed)
  }

  /** The screen of that display */
  get screen(): TypingScreen {
    return this.gates[this.device].screen
  }

  /**
   * Opening: the lamps are on at night, then straight into the display.
   * @param vh position on the page, see ENTRY
   * @param inside picture of what lies behind the glass, drawn for the camera as this call leaves it
   */
  update(
    vh: number,
    time: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    isPortrait: boolean,
    inside: THREE.Texture | null,
    drawing: THREE.Vector2,
  ) {
    this.switchPictureLights(dt)
    this.powerOn(dt)
    this.device = visitorDevice()
    const lean = clamp01(vh / 120)
    const dive = through(ENTRY.dive, vh)
    const gate = this.gates[this.device]
    const hero = this.heroShot(isPortrait)
    const cover = gate.coverDistance(DIVE_FOV, this.aspect)

    if (this.intro < 1) this.intro = Math.min(1, this.intro + dt / INTRO_SECONDS)
    const settle = 1 - (1 - this.intro) ** 3
    // Always forward: from a step behind, through the reading position, to the glass. The camera finds the line of sight
    // early and keeps getting faster, so it goes through the glass instead of stopping at it
    const back = hero.pos.clone().sub(hero.look).multiplyScalar(0.3 * (1 - settle))
    const rush = Math.pow(dive, RUSH)
    const move = rush + (1 - rush) * smooth(0, 1, lean) * 0.04
    const beside = hero.pos.clone().sub(gate.center)
    const ahead = beside.dot(gate.normal)
    beside.addScaledVector(gate.normal, -ahead).multiplyScalar(1 - smooth(0, 0.9, dive))
    this.speed = ((ahead - cover) * RUSH) / (ENTRY.dive[1] - ENTRY.dive[0])
    this.targetPos.copy(gate.center).add(beside).addScaledVector(gate.normal, THREE.MathUtils.lerp(ahead, cover, move)).add(back)
    this.targetLook.lerpVectors(hero.look, gate.center, smooth(0, 0.6, dive))
    const sway = (1 - move) * (this.device === 'monitor' ? 0.08 : 0.02)
    this.targetPos.x += pointerX * sway
    this.targetPos.y += pointerY * sway * 0.55

    // Scroll is already eased, so the camera only softens small steps and is exact at the glass
    const damp = this.intro < 1 ? 1 : 1 - Math.exp(-dt * THREE.MathUtils.lerp(7, 60, smooth(0.5, 0.86, dive)))
    this.curPos.lerp(this.targetPos, damp)
    this.curLook.lerp(this.targetLook, damp)
    const rest = 1 - smooth(0, 0.84, dive)
    this.place(
      { pos: this.curPos, look: this.curLook },
      THREE.MathUtils.lerp(DIVE_FOV, isPortrait ? 46 : 39, rest),
      isPortrait ? 0 : -0.12 * rest,
      isPortrait ? 0.11 * rest : 0,
    )

    const clear = through(ENTRY.clear, vh)
    for (const g of Object.values(this.gates)) g.setClear(g === gate ? clear : 0, 1 - smooth(0.4, 0.8, clear), inside, drawing)
    this.animateDetails(time, dt, through(ENTRY.command, vh))
  }

  /**
   * Straight in front of the photo wall, with the lower edge of what matters at `low` of the screen height.
   * `h` metres above that edge have to fit, and `w` metres across.
   */
  private facing(x: number, bottom: number, w: number, h: number, low: number, fov: number): Shot {
    const seen = Math.max(h / low, w / this.aspect)
    const away = Math.min(3.9, seen / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2))))
    const y = bottom + (low - 0.5) * seen
    return { pos: new THREE.Vector3(x + 0.03, y, away), look: new THREE.Vector3(x, y, 0) }
  }

  /** Where the camera stands once it has come out of the display, before it turns to the photo wall */
  private deskShot(isPortrait: boolean): Shot {
    const back = isPortrait ? 0.55 : 0
    return this.device === 'laptop'
      ? { pos: new THREE.Vector3(0.95, 1.34, 1.75 + back * 0.4), look: new THREE.Vector3(1.32, 1.04, 0.3) }
      : { pos: new THREE.Vector3(0.1, 1.32, 1.9 + back), look: new THREE.Vector3(0.5, 1.12, 0.3) }
  }

  /** The display on the way out: the camera flies out of it just as fast as it goes on from there */
  wayBack(isPortrait: boolean): Window3D {
    this.device = visitorDevice()
    const gate = this.gates[this.device]
    const cover = gate.coverDistance(DIVE_FOV, this.aspect)
    const length = EXIT.desk[1] - EXIT.desk[0]
    const far = this.deskShot(isPortrait).pos.distanceTo(gate.axis(cover))
    // Small displays stand for the same board, so the same pace there is less of it here
    const speed = Math.min((1.9 * far) / length, 0.11 * cover)
    return gate.window(DIVE_FOV, this.aspect, speed)
  }

  /**
   * Ending: backwards out of the display to the desk, along the photo wall, and back to the desk.
   * @param vh position on the page, see EXIT
   * @param inside picture of what lies behind the glass, drawn for the camera as this call leaves it
   */
  updateEnding(
    vh: number,
    time: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    isPortrait: boolean,
    inside: THREE.Texture | null,
    drawing: THREE.Vector2,
  ) {
    const window = this.wayBack(isPortrait)
    const gate = this.gates[this.device]
    // Share of the way from the glass to the last view of the desk, in the measure of the stops below
    const t = 0.15 + (vh - EXIT.desk[1]) / 380
    this.switchPictureLights(dt, t)
    // Someone who jumped here during the opening finds every lamp on
    this.powerOn(this.since === Infinity ? dt : POWER_ON_SECONDS)
    const desk: Shot = this.device !== 'monitor'
      ? this.heroShot(isPortrait)
      : { pos: new THREE.Vector3(-0.42, 1.3, 2.16), look: new THREE.Vector3(0.76, 1.08, 0.34) }
    // The caption covers the lower part of the screen; the pictures stay above it
    const low = isPortrait ? 0.7 : THREE.MathUtils.clamp(1 - 150 / globalThis.innerHeight, 0.62, 0.82)
    const fov = isPortrait ? 52 : 40
    const out = through(EXIT.desk, vh)
    const first = this.deskShot(isPortrait)
    if (out < 1) {
      // Out of the glass along its axis, without slowing down there, then round to the first view of the desk
      const s2 = out * out
      const s3 = s2 * out
      gate.axis(window.cover, this.targetPos).multiplyScalar(2 * s3 - 3 * s2 + 1)
      this.targetPos.addScaledVector(gate.normal, window.speed * (EXIT.desk[1] - EXIT.desk[0]) * (s3 - 2 * s2 + out))
      this.targetPos.addScaledVector(first.pos, 3 * s2 - 2 * s3)
      this.targetLook.lerpVectors(gate.center, first.look, smooth(0.12, 1, out))
    } else {
      const stops: (Shot & { t: number })[] = [
        { t: 0.15, ...first },
        { t: 0.27, ...this.facing(-2.36, 1.0, isPortrait ? 1.3 : 2.35, 1.5, low, fov) },
        { t: 0.35, ...this.facing(isPortrait ? -3.09 : -3.04, 1.322, 0.83, 0.88, low, fov) },
        { t: 0.43, ...this.facing(isPortrait ? -3.09 : -3.07, 1.322, 0.77, 0.7, low, fov) },
        { t: 0.54, ...this.facing(-2.2, 1.228, 0.9, 0.86, low, fov) },
        { t: 0.64, ...this.facing(isPortrait ? -1.68 : -1.96, 1.24, isPortrait ? 0.62 : 0.9, 0.8, low, fov) },
        { t: 0.84, ...desk },
        { t: 1.0, ...desk },
      ]
      let i = 0
      while (i < stops.length - 2 && t > stops[i + 1].t) i++
      const a = stops[i]
      const b = stops[i + 1]
      const k = smooth(a.t, b.t, t)
      this.targetPos.lerpVectors(a.pos, b.pos, k)
      this.targetLook.lerpVectors(a.look, b.look, k)
    }
    const free = smooth(0.3, 1, out) * (isPortrait ? 0.4 : 1)
    this.targetPos.x += pointerX * 0.05 * free
    this.targetPos.y += pointerY * 0.03 * free

    // Exact at the glass, where the camera of the board takes over
    const jumped = time - this.lastEnding > 0.4
    this.lastEnding = time
    const damp = jumped || out < 0.12 ? 1 : 1 - Math.exp(-dt * THREE.MathUtils.lerp(40, 6, smooth(0.12, 1, out)))
    this.curPos.lerp(this.targetPos, damp)
    this.curLook.lerp(this.targetLook, damp)

    const contact = smooth(0.68, 0.9, t)
    const roomFov = isPortrait ? THREE.MathUtils.lerp(52, 46, contact) : 40
    this.place(
      { pos: this.curPos, look: this.curLook },
      THREE.MathUtils.lerp(DIVE_FOV, roomFov, smooth(0, 1, out)),
      isPortrait ? 0 : -0.12 * contact,
      isPortrait ? 0.11 * contact : 0,
      t > 0.21 && t < 0.72 ? AT_WALL : AT_DESK,
    )

    const clear = inside ? 1 - through(EXIT.close, vh) : 0
    for (const g of Object.values(this.gates)) g.setClear(g === gate ? clear : 0, 1 - smooth(0.4, 0.8, clear), inside, drawing)
    // The terminal goes once the camera has turned away from it
    this.animateDetails(time, dt, t < 0.26 ? 1 : 0)
  }
}


function waitForImage(t: THREE.Texture): Promise<void> {
  const img = t.image as HTMLImageElement | undefined
  if (img?.complete && img.naturalWidth) return Promise.resolve()
  return new Promise((resolve) => {
    const started = performance.now()
    const poll = () => {
      const im = t.image as HTMLImageElement | undefined
      if ((im && im.complete && im.naturalWidth) || performance.now() - started > 8000) resolve()
      else setTimeout(poll, 30)
    }
    poll()
  })
}
