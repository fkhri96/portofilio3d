import * as THREE from 'three'
import { getMaterials } from '../engine/materials'
import { musicBus } from '../film/journey'
import { createCanvasTexture } from '../islands/kit'
import { gltfLoader, photoTexture } from '../world/PhotoAssets'
import { KEYBOARD } from './room/keyboard'
import { MUG } from './room/layout'
import { bakeRange, bindBakedRoomMaterial, roomSurface, type Mood, type RoomBake, type SpillUniforms } from './room/roomMaterials'
import { ScreenGate } from './room/ScreenGate'
import { TypingScreen } from './room/TypingScreen'
import { GALLERY_X, WallGallery } from './room/WallGallery'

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
const INTRO_SECONDS = 2.6

type Device = 'monitor' | 'laptop' | 'phone'

/** Which display on the desk stands in for the one the visitor is holding */
function visitorDevice(): Device {
  const w = window.innerWidth
  const h = window.innerHeight
  const short = Math.min(w, h)
  const long = Math.max(w, h)
  if (short < 600) return w <= h ? 'phone' : 'monitor'
  if (w <= h) return w <= 1100 ? 'laptop' : 'monitor'
  return long <= 1400 && window.matchMedia('(pointer: coarse)').matches ? 'laptop' : 'monitor'
}

interface Shot {
  pos: THREE.Vector3
  look: THREE.Vector3
}

/**
 * Ael's room, modelled in Blender and lit twice with Cycles: moonlit for the opening, sunrise for the ending.
 * The PC types by itself; scrolling runs a command, and the display becomes a live window into the next world.
 * Each visitor enters through their own kind of display: monitor, laptop (tablets) or phone.
 */
export class RoomScene {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  ready = false

  private readonly typing = new TypingScreen('monitor')
  private readonly laptop = new TypingScreen('laptop')
  private readonly phone = new TypingScreen('phone')
  private readonly gates: Record<Device, ScreenGate> = {
    monitor: new ScreenGate(this.typing.texture, this.typing.look, 340),
    laptop: new ScreenGate(this.laptop.texture, this.laptop.look, 260),
    phone: new ScreenGate(this.phone.texture, this.phone.look, 150),
  }
  private device: Device = visitorDevice()
  private readonly gallery = new WallGallery()
  private readonly keys: SpillUniforms = { uKeyDown: { value: new Float32Array(96) } }
  private readonly keyIndex = new Map<string, number>()

  private readonly halos: { sprite: THREE.Sprite; night: number; day: number }[] = []
  private readonly glowMats: { mat: THREE.MeshBasicMaterial; base: THREE.Color; night: number; day: number }[] = []
  private readonly baked: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; bake: RoomBake }[] = []
  private readonly steam: THREE.Mesh[] = []
  private readonly dust: THREE.Points
  private readonly dustUniforms = { uTime: { value: 0 }, uLight: { value: new THREE.Color() } }
  private backdrop: THREE.MeshBasicMaterial | null = null
  private readonly backdrops: Record<Mood, THREE.Texture>
  private readonly env: Record<Mood, THREE.Texture | null> = { malam: null, pagi: null }
  private gramoVinyl: THREE.Object3D | null = null
  private gramoArm: THREE.Object3D | null = null

  /** Light of the back wall, which also falls on the pictures */
  private wall: Record<Mood, THREE.Texture> | null = null
  private mood: Mood | null = null
  private intro = 1
  private readonly curPos = new THREE.Vector3(-0.55, 1.36, 2.45)
  private readonly curLook = new THREE.Vector3(0.72, 1.1, 0.35)
  private readonly targetPos = new THREE.Vector3()
  private readonly targetLook = new THREE.Vector3()

  constructor() {
    this.scene.background = new THREE.Color('#04070f')
    this.camera = new THREE.PerspectiveCamera(39, window.innerWidth / window.innerHeight, 0.03, 30)

    this.backdrops = {
      malam: photoTexture(`${BAKED}/latar_malam.webp`, true, false),
      pagi: photoTexture(`${BAKED}/latar_pagi.webp`, true, false),
    }

    this.scene.add(this.gallery.group)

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

  /** Loads the model, then captures one reflection probe per mood */
  async load(renderer: THREE.WebGLRenderer) {
    const gltf = await gltfLoader.loadAsync('/models/kamar.glb')
    const pending: THREE.Texture[] = []
    const lightmap = (name: string, mood: Mood) => {
      const t = photoTexture(`${BAKED}/cahaya_${name}_${mood}.webp`, true, false, 4)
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
      LIGHTMAPPED.map((n) => [n, { kind: 'map' as const, night: lightmap(n, 'malam'), day: lightmap(n, 'pagi') }]),
    )

    this.wall = { malam: lights.dinding.night, pagi: lights.dinding.day }

    for (const mesh of meshes) {
      const part = partOf(mesh)
      const matName = ((mesh.material as THREE.Material).name || '').replace(/^K_/, '')

      const display = DISPLAYS[part]
      if (display) {
        this.gates[display].attach(mesh, this.scene)
        continue
      }
      if (part === 'nyala') {
        mesh.material = this.glow(new THREE.MeshBasicMaterial({ color: '#ffd9a6' }), 2.6, 0.55)
        continue
      }
      if (part === 'nyala_pc') {
        mesh.material = this.glow(new THREE.MeshBasicMaterial({ color: '#2f74ff' }), 1.7, 1)
        continue
      }
      if (matName.endsWith('_Glass')) {
        mesh.material = new THREE.MeshStandardMaterial({
          name: 'kaca',
          color: '#0a1020',
          roughness: 0.04,
          transparent: true,
          opacity: 0.1,
          depthWrite: false,
        })
        mesh.renderOrder = 2
        this.baked.push({ mesh, mat: mesh.material as THREE.MeshStandardMaterial, bake: { kind: 'vertex' } })
        continue
      }
      if (matName === 'desk_lamp_arm_01_light') {
        mesh.material = this.glow(new THREE.MeshBasicMaterial({ color: '#ffe0b0' }), 5, 1.6)
        this.addHalo(mesh, 0.62, '#ffb566', 0.75, 0.08)
        continue
      }

      const mat = roomSurface(matName)
      if (part === 'kain') mat.side = THREE.DoubleSide
      let bake: RoomBake
      if (LIGHTMAPPED.includes(part)) {
        bake = lights[part]
      } else {
        bake = { kind: 'vertex' }
        // COLOR_0 holds the night light, COLOR_1 the morning light
        const g = mesh.geometry
        g.userData.malam = g.getAttribute('color')
        g.userData.pagi = g.getAttribute('color_1') ?? g.getAttribute('color')
        g.deleteAttribute('color_1')
      }
      if (part === 'papan_tik') {
        mat.map = this.legendTexture()
        mat.color.setRGB(0.2, 0.21, 0.24)
        mat.roughness = 0.55
        bindBakedRoomMaterial(mat, bake, this.keys)
      } else {
        bindBakedRoomMaterial(mat, bake)
      }
      mesh.material = mat
      this.baked.push({ mesh, mat, bake })
      if (part === 'gramo_vinyl') this.gramoVinyl = mesh.parent?.name === 'gramo_vinyl' ? mesh.parent : mesh
      if (part === 'gramo_arm') this.gramoArm = mesh.parent?.name === 'gramo_arm' ? mesh.parent : mesh
    }
    this.scene.add(gltf.scene)
    this.buildOutside()

    await Promise.all(pending.map((t) => waitForImage(t)))
    this.captureReflections(renderer)
    this.setMood('malam')
    this.ready = true
  }

  private glow(mat: THREE.MeshBasicMaterial, night: number, day: number) {
    this.glowMats.push({ mat, base: mat.color.clone(), night, day })
    return mat
  }

  /** Soft bloom around a lamp, so it reads as switched on */
  private addHalo(source: THREE.Mesh, size: number, color: string, night: number, day: number) {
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
      new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    new THREE.Box3().setFromObject(source).getCenter(sprite.position)
    sprite.scale.setScalar(size)
    this.halos.push({ sprite, night, day })
    this.scene.add(sprite)
  }

  private buildOutside() {
    this.backdrop = new THREE.MeshBasicMaterial({ map: this.backdrops.malam })
    const geo = new THREE.PlaneGeometry(11, 5.5)
    // Shared photo textures count v from the top
    const uv = geo.getAttribute('uv')
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const view = new THREE.Mesh(geo, this.backdrop)
    view.rotation.y = -Math.PI / 2
    view.position.set(5.4, 1.75, 0.1)
    this.scene.add(view)
  }

  private captureReflections(renderer: THREE.WebGLRenderer) {
    const pmrem = new THREE.PMREMGenerator(renderer)
    const position = new THREE.Vector3(0.55, 1.15, 1.0)
    const hidden = [this.dust, ...this.steam, ...this.halos.map((h) => h.sprite)].filter((o) => o.visible)
    hidden.forEach((o) => (o.visible = false))
    for (const mood of ['malam', 'pagi'] as const) {
      this.setMood(mood)
      this.env[mood] = pmrem.fromScene(this.scene, 0, 0.05, 20, { size: 128, position }).texture
      this.mood = null
    }
    hidden.forEach((o) => (o.visible = true))
    pmrem.dispose()
  }

  private setMood(mood: Mood) {
    if (this.mood === mood) return
    this.mood = mood
    const env = this.env[mood]
    bakeRange.value = mood === 'malam' ? 2.4 : 4
    for (const { mesh, mat, bake } of this.baked) {
      if (bake.kind === 'map') mat.lightMap = mood === 'malam' ? bake.night : bake.day
      else if (mesh.geometry.userData[mood]) mesh.geometry.setAttribute('color', mesh.geometry.userData[mood])
      mat.envMap = env
      mat.envMapIntensity = mood === 'malam' ? 1.15 : 0.8
    }
    if (this.wall) this.gallery.setMood(this.wall[mood], env)
    for (const h of this.halos) h.sprite.material.opacity = mood === 'malam' ? h.night : h.day
    for (const g of this.glowMats) g.mat.color.copy(g.base).multiplyScalar(mood === 'malam' ? g.night : g.day)
    if (this.backdrop) {
      this.backdrop.map = this.backdrops[mood]
      this.backdrop.color.setScalar(mood === 'malam' ? 1.1 : 1.9)
    }
    this.dustUniforms.uLight.value.set(mood === 'malam' ? '#5d86d8' : '#ffd29a').multiplyScalar(mood === 'malam' ? 0.35 : 0.8)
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

  /** Starts the slow push forward into the room, once the loader lets go of the picture */
  startIntro() {
    this.intro = 0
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

  /** The next (or previous) world, rendered by the director while the portal is visible */
  setWorld(texture: THREE.Texture | null, tint: THREE.ColorRepresentation, title: string) {
    this.gates[this.device].setWorld(texture, tint, title)
  }

  private setPortal(open: number, lock: number, glass: number, matrix: number, drawing: THREE.Vector2) {
    for (const [name, gate] of Object.entries(this.gates)) {
      if (name === this.device) gate.setPortal(open, lock, glass, matrix, drawing)
      else gate.setPortal(0, 0, 0, 0, drawing)
    }
  }

  private place(shot: Shot, fov: number, shiftX: number, shiftY: number) {
    const w = window.innerWidth
    const h = window.innerHeight
    this.camera.position.copy(shot.pos)
    this.camera.lookAt(shot.look)
    this.camera.aspect = w / Math.max(1, h)
    this.camera.fov = fov
    this.camera.setViewOffset(w, h, w * shiftX, h * shiftY, w, h)
    this.camera.updateProjectionMatrix()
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

  /** Opening: the lamps are on at night, then straight into the display. `t` covers `hero` and `portalIn`. */
  update(
    t: number,
    heroShare: number,
    time: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    isPortrait: boolean,
    drawing: THREE.Vector2,
  ) {
    this.setMood('malam')
    this.device = visitorDevice()
    const lean = clamp01(t / heroShare)
    const dive = clamp01((t - heroShare * 0.72) / (1 - heroShare * 0.72))
    const gate = this.gates[this.device]
    const hero = this.heroShot(isPortrait)
    const end = gate.axis(gate.coverDistance(DIVE_FOV, this.aspect))

    if (this.intro < 1) this.intro = Math.min(1, this.intro + dt / INTRO_SECONDS)
    const settle = 1 - (1 - this.intro) ** 3
    // Always forward: from a step behind, through the reading position, to the glass
    const back = hero.pos.clone().sub(hero.look).multiplyScalar(0.3 * (1 - settle))
    const move = smooth(0, 0.84, dive) * 0.96 + smooth(0, 1, lean) * 0.04
    this.targetPos.lerpVectors(hero.pos, end, move).add(back)
    this.targetLook.lerpVectors(hero.look, gate.center, smooth(0, 0.5, dive))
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
      isPortrait ? 0.17 * rest : 0,
    )

    const command = dive <= 0.02 ? 0 : clamp01((dive - 0.02) / 0.34)
    const open = clamp01((dive - 0.35) / 0.43)
    this.setPortal(open, smooth(0.6, 0.84, dive), Math.sin(Math.PI * smooth(0.6, 0.98, dive)), clamp01((dive - 0.7) / 0.3), drawing)
    gate.stream.update(clamp01((dive - 0.26) / 0.72), time, this.camera.position.distanceTo(gate.center))
    this.animateDetails(time, dt, command)
    return open
  }

  /**
   * Ending: out of the display into the sunrise room, along the photo wall, then to the desk.
   * Mirrors the opening, so the journey closes where it started.
   */
  updateEnding(
    t: number,
    time: number,
    dt: number,
    pointerX: number,
    pointerY: number,
    isPortrait: boolean,
    drawing: THREE.Vector2,
  ) {
    this.setMood('malam')
    this.device = visitorDevice()
    const gate = this.gates[this.device]
    const screen: Shot = { pos: gate.axis(gate.coverDistance(DIVE_FOV, this.aspect)), look: gate.center.clone() }
    const desk: Shot = this.device !== 'monitor'
      ? this.heroShot(isPortrait)
      : { pos: new THREE.Vector3(-0.42, 1.3, 2.16), look: new THREE.Vector3(0.76, 1.08, 0.34) }
    const g = GALLERY_X
    const back = isPortrait ? 0.55 : 0
    const stops: (Shot & { t: number })[] = [
      { t: 0.0, ...screen },
      { t: 0.03, ...screen },
      this.device === 'laptop'
        ? { t: 0.17, pos: new THREE.Vector3(0.95, 1.34, 1.75 + back * 0.4), look: new THREE.Vector3(1.32, 1.04, 0.3) }
        : { t: 0.17, pos: new THREE.Vector3(0.1, 1.32, 1.9 + back), look: new THREE.Vector3(0.5, 1.12, 0.3) },
      { t: 0.31, pos: new THREE.Vector3(g - 1.52, 1.56, 1.06 + back * 0.6), look: new THREE.Vector3(g - 1.62, 1.57, 0.05) },
      { t: 0.38, pos: new THREE.Vector3(g - 1.5, 1.56, 1.02 + back * 0.6), look: new THREE.Vector3(g - 1.6, 1.57, 0.05) },
      { t: 0.54, pos: new THREE.Vector3(g - 0.86, 1.56, 1.1 + back * 0.6), look: new THREE.Vector3(g - 0.84, 1.55, 0.05) },
      { t: 0.63, pos: new THREE.Vector3(g - 0.6, 1.56, 1.1 + back * 0.6), look: new THREE.Vector3(g - 0.62, 1.55, 0.05) },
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
    const free = smooth(0.05, 0.2, t) * (isPortrait ? 0.4 : 1)
    this.targetPos.x += pointerX * 0.05 * free
    this.targetPos.y += pointerY * 0.03 * free

    const damp = 1 - Math.exp(-dt * THREE.MathUtils.lerp(60, 6, smooth(0.03, 0.16, t)))
    this.curPos.lerp(this.targetPos, damp)
    this.curLook.lerp(this.targetLook, damp)

    const contact = smooth(0.68, 0.9, t)
    const out = smooth(0.03, 0.17, t)
    const roomFov = isPortrait ? THREE.MathUtils.lerp(52, 46, contact) : 40
    this.place(
      { pos: this.curPos, look: this.curLook },
      THREE.MathUtils.lerp(DIVE_FOV, roomFov, out),
      isPortrait ? 0 : -0.12 * contact,
      isPortrait ? 0.17 * contact : 0,
    )

    const open = 1 - clamp01((t - 0.1) / 0.1)
    this.setPortal(open, 1 - smooth(0.055, 0.12, t), Math.sin(Math.PI * smooth(0, 0.11, t)), 1 - clamp01(t / 0.085), drawing)
    gate.stream.update(0, time, 1)
    this.animateDetails(time, dt, 0)
    return open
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
