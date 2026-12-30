import * as THREE from 'three'
import { PROFILE } from '../../data/profile'
import { handset } from '../../engine/handset'
import { swing, type Orbit } from '../../engine/orbit'
import { calm } from '../../engine/tour'
import { HANDSET, nearHandset, projectAhead } from '../../film/handset'
import { PHOTO_TONE } from '../../world/Hour'
import { gltfLoader, projectAndBake } from '../../world/PhotoAssets'
import { fernClump, loadNatureLibrary } from '../../world/PhotoNature'
import { SmoothLayer } from '../../world/SmoothLayer'
import { Display } from './Display'

const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils

const COUNT = PROFILE.projects.length
/** As modelled in blender/skrip/hp_kolam.py, in metres: a phone, the height of its middle, and how far it goes down */
const PHONE = { w: 0.08, h: 0.1434, middle: 0.092, sink: 0.1514 }
/** They stand on a circle round the viewer, so that the neighbours turn towards him */
const ROW = { step: degToRad(5), radius: 1.066, middle: (COUNT - 1) / 2 }
const FOV = 30
const TAN = Math.tan(degToRad(FOV / 2))

const rgb = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b)

/** The stone at the pool of Baburai with nine blocks of andesite, out of which the phones rise, seen from close by. */
export class HandsetStage {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 40)
  ready = false
  /** Radius of the blur of everything behind the row, as a share of the screen's height */
  blur = 0
  private seen = false
  private ahead = 0

  /** Smooth edges where the canvas has none */
  private readonly smooth: SmoothLayer | null
  private readonly phones: { group: THREE.Group; stand: THREE.Matrix4; display: Display; face: THREE.Object3D }[] = []
  /** How far every phone has come up, and the light its display gives, for the stone round it */
  private readonly uUp = { value: new Array<number>(COUNT).fill(0) }
  private readonly uGlow = { value: Array.from({ length: COUNT }, () => new THREE.Color(0, 0, 0)) }
  private readonly table = new THREE.Matrix4()
  private facing = 0

  private readonly at: Orbit = { at: new THREE.Vector3(), side: 0, lift: 0, away: 0.4 }
  private readonly arm = new THREE.Vector3()
  private readonly caster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.smooth = renderer.getContext().getContextAttributes()?.antialias ? null : new SmoothLayer()
  }

  /** Whether there is anything of it to draw */
  get visible() {
    return this.ready && this.seen
  }

  async load(): Promise<void> {
    const { renderer, scene } = this
    const [gltf, around] = await Promise.all([gltfLoader.loadAsync('/models/hp-kolam.glb'), this.surroundings()])
    const root = gltf.scene
    root.updateMatrixWorld(true)
    const find = (name: string) => root.getObjectByName(name)
    const mesh = (name: string) => find(name) as THREE.Mesh<THREE.BufferGeometry>
    const table = find('H_meja')!
    this.table.copy(table.matrixWorld)
    this.facing = new THREE.Euler().setFromQuaternion(table.quaternion, 'YXZ').y

    mesh('H_batu').material = this.stone(0.26, 0.46, 0.5, 0.1)
    mesh('H_alas').material = this.stone(0.12, 0.34, 0.9, 0)

    // An even black border all round: satin edges, and glass that begins where they end
    const frame = new THREE.MeshPhysicalMaterial({ color: rgb(0.018, 0.0185, 0.021), metalness: 0.6, roughness: 0.3, envMapIntensity: 1.6 })
    const glass = new THREE.MeshPhysicalMaterial({ color: rgb(0.0035, 0.0035, 0.004), roughness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.04 })
    const body = mesh('P_rangka').geometry
    const front = mesh('P_kaca').geometry
    const picture = mesh('P_layar').geometry
    find('H_hp')!.removeFromParent()
    PROFILE.projects.forEach((project, k) => {
      const stand = find(`H_hp_${k}`)
      if (!stand) return
      const display = new Display(project.phone.map((name) => `/assets/projects/hp/${name}.webp`), around, this.smooth !== null)
      const face = new THREE.Mesh(front, glass)
      const group = new THREE.Group().add(new THREE.Mesh(body, frame), face, new THREE.Mesh(picture, display.material))
      group.matrixAutoUpdate = false
      scene.add(group)
      this.phones.push({ group, stand: stand.matrixWorld.clone(), display, face })
    })

    const fern = fernClump(0.17, 3)
    fern.position.set(0.46, -0.012, -0.12)
    table.add(fern)

    // Most of the light comes down the gorge from above the falls
    const sky = new THREE.DirectionalLight(rgb(0.95, 1, 0.98), 0.9)
    sky.position.set(0, PHONE.middle, 0).applyMatrix4(this.table)
    sky.target.position.copy(sky.position)
    sky.position.add(new THREE.Vector3(-0.55, 1, -0.6))
    scene.add(root, sky, sky.target)
    const pmrem = new THREE.PMREMGenerator(renderer)
    scene.environment = pmrem.fromEquirectangular(around).texture
    pmrem.dispose()

    // Its leaves have to be there before the programs are made
    await loadNatureLibrary()
    const { toneMapping } = renderer
    renderer.toneMapping = PHOTO_TONE
    this.smooth?.prepare(renderer)
    if (this.smooth) renderer.setRenderTarget(this.smooth.target)
    const compiled = renderer.compileAsync(scene, this.camera)
    renderer.setRenderTarget(null)
    renderer.toneMapping = toneMapping
    await compiled
    // One picture after the other: all at once would hold up whatever is on the screen meanwhile
    for (const { display } of this.phones) await display.load(0, renderer).catch((err) => console.error('Layar HP gagal dimuat.', err))
    this.ready = true
  }

  /** Draws it over the place, which is on the canvas already */
  draw(exposure: number) {
    const { renderer, scene, camera, smooth } = this
    const { autoClear, toneMapping } = renderer
    renderer.toneMapping = PHOTO_TONE
    renderer.toneMappingExposure = exposure
    if (smooth) smooth.draw(renderer, scene, camera)
    else {
      renderer.autoClear = false
      renderer.clearDepth()
      renderer.render(scene, camera)
      renderer.autoClear = autoClear
    }
    renderer.toneMapping = toneMapping
  }

  /** The gorge as it is seen from the stone, for the reflections; stored as (byte / 255) ^ 2.2 * 6 */
  private async surroundings(): Promise<THREE.DataTexture> {
    const image = await new THREE.ImageLoader().loadAsync('/textures/baburai/pantul_hp.webp')
    const { width, height } = image
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const c = canvas.getContext('2d', { willReadFrequently: true })!
    c.drawImage(image, 0, 0)
    const bytes = c.getImageData(0, 0, width, height).data
    const light = new Uint16Array(width * height * 4)
    const value = Array.from({ length: 256 }, (_, b) => THREE.DataUtils.toHalfFloat((b / 255) ** 2.2 * 6))
    const one = THREE.DataUtils.toHalfFloat(1)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const from = ((height - 1 - y) * width + x) * 4
        const to = (y * width + x) * 4
        for (let k = 0; k < 3; k++) light[to + k] = value[bytes[from + k]]
        light[to + 3] = one
      }
    }
    const round = new THREE.DataTexture(light, width, height, THREE.RGBAFormat, THREE.HalfFloatType)
    round.mapping = THREE.EquirectangularReflectionMapping
    round.minFilter = round.magFilter = THREE.LinearFilter
    round.wrapS = THREE.RepeatWrapping
    round.needsUpdate = true
    return round
  }

  /**
   * @param size metres one tile of the photographed rock covers
   * @param natural share of its own colour
   */
  private stone(size: number, roughness: number, shine: number, natural: number): THREE.Material {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness })
    m.envMapIntensity = shine
    projectAndBake(m, { flat: 'rock_face_03', steep: 'rock_face_03', flatSize: size, steepSize: size, relief: 1.05, natural }, { kind: 'vertex' })
    const base = m.onBeforeCompile
    const key = m.customProgramCacheKey()
    // The light was baked without the phones. The second colour holds the share of it that is left behind one that is up,
    // and how much of the light of its display arrives
    m.onBeforeCompile = (shader, renderer) => {
      base.call(m, shader, renderer)
      shader.uniforms.uUp = this.uUp
      shader.uniforms.uGlow = this.uGlow
      const f = (v: number) => v.toFixed(5)
      shader.vertexShader = `attribute vec4 color_1; uniform float uUp[${COUNT}]; uniform vec3 uGlow[${COUNT}]; varying vec3 vPhone;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float k = clamp(atan(position.x, ${f(ROW.radius)} - position.z) / ${f(ROW.step)} + ${f(ROW.middle)}, 0.0, ${f(COUNT - 1)});
          int a = int(k), b = min(a + 1, ${COUNT - 1});
          float between = smoothstep(0.42, 0.58, fract(k));
          vPhone = vec3(mix(1.0, color_1.r, mix(uUp[a], uUp[b], between))) + color_1.g * 1.7 * mix(uGlow[a], uGlow[b], between);
        }`,
      )
      shader.fragmentShader = `varying vec3 vPhone;\n${shader.fragmentShader}`.replace('#include <roughnessmap_fragment>', 'diffuseColor.rgb *= vPhone;\n#include <roughnessmap_fragment>')
    }
    m.customProgramCacheKey = () => `${key}|hp`
    return m
  }

  /**
   * Leads the camera of the place to the row and back, and moves the phones.
   * @param s vh from the start of `allProjects`
   */
  update(s: number, dt: number, world: THREE.PerspectiveCamera, pointerX: number, pointerY: number) {
    const near = this.ready ? nearHandset(s) : 0
    // Whoever only scrolls gets to see every project as well
    const ahead = projectAhead(s, COUNT)
    if (ahead !== this.ahead) handset.show(near > 0 ? handset.index + ahead - this.ahead : ahead)
    this.ahead = ahead
    handset.near = near
    handset.update(dt)
    this.seen = s > -8 && s < 208
    this.blur = 0.014 * smoothstep(near, 0.35, 1)
    if (!this.visible) return

    const w = window.innerWidth
    const h = window.innerHeight
    const { at } = this
    const { pos } = handset
    const upright = w < h
    // Share of the height a phone takes up; on an upright screen the edges of its neighbours stay in the picture
    const tall = upright ? Math.min(0.6, (0.67 * w * PHONE.h) / (PHONE.w * h)) : 0.765
    handset.pitch = (ROW.step * ROW.radius * tall * h) / PHONE.h
    const angle = (pos - ROW.middle) * ROW.step
    at.at.set(ROW.radius * Math.sin(angle), PHONE.middle, ROW.radius * (1 - Math.cos(angle))).applyMatrix4(this.table)
    at.side = this.facing - angle - pointerX * 0.03
    at.lift = 0.024 + pointerY * 0.018
    at.away = PHONE.h / tall / (2 * TAN)
    if (near > 0) {
      // On leaving, the eye goes ahead to the falls
      swing(world, at, near, this.arm, s > HANDSET.away[0] ? smoothstep(near, 0.45, 1) : near)
      world.fov = lerp(world.fov, FOV, near)
      const v = world.view
      // The copy stands on the left. The last one has no neighbour, and comes further into the picture instead
      const x = upright ? 0.5 : lerp(0.575, 0.66, clamp(pos - (COUNT - 2), 0, 1))
      const y = upright ? 0.12 + tall / 2 : 0.537
      world.setViewOffset(w, h, lerp(v?.enabled ? v.offsetX : 0, (0.5 - x) * w, near), lerp(v?.enabled ? v.offsetY : 0, (0.5 - y) * h, near), w, h)
      world.updateProjectionMatrix()
      world.updateMatrixWorld()
    }

    const { camera } = this
    camera.position.copy(world.position)
    camera.quaternion.copy(world.quaternion)
    camera.fov = world.fov
    camera.aspect = w / h
    camera.view = world.view
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    // They come up one after the other when the visitor arrives
    const arrived = clamp((s - HANDSET.rise[0]) / (HANDSET.rise[1] - HANDSET.rise[0]), 0, 1)
    this.phones.forEach(({ group, stand, display }, k) => {
      const off = k - pos
      const turn = clamp(off, 0, 4) * 0.13
      const risen = smoothstep(arrived, turn, turn + 0.48)
      // The one that has been passed goes down into its stone and makes room
      const up = risen * smoothstep(off, -0.76, -0.08)
      group.visible = up > 0.004
      this.uUp.value[k] = up
      display.update(dt, smoothstep(up, 0.12, 0.5), near > 0.9 && Math.abs(off) < 0.2 && !calm, this.renderer)
      this.uGlow.value[k].copy(display.light).multiplyScalar(up * up)
      if (!group.visible) return
      group.matrix.makeTranslation(0, (up - 1) * PHONE.sink, 0).premultiply(stand)
      group.matrixWorldNeedsUpdate = true
    })
  }

  /** Number of the phone at a point of the window, -1 when there is none */
  phoneAt(x: number, y: number): number {
    if (!this.visible) return -1
    this.caster.setFromCamera(this.pointer.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), this.camera)
    const hit = this.caster.intersectObjects(this.phones.filter((p) => p.group.visible).map((p) => p.face), false)[0]
    return hit ? this.phones.findIndex((p) => p.face === hit.object) : -1
  }
}
