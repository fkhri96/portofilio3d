import * as THREE from 'three'
import { lookAround, type LookPlace } from '../engine/lookAround'
import { calm, TourCamera, type TourPlan } from '../engine/tour'
import { getMaterials } from '../engine/materials'
import { callOuts, STAGES } from '../film/buildStages'
import {
  applyBakedLight,
  gltfLoader,
  glowAtNight,
  glowOf,
  nightfall,
  photoTexture,
  surfaceMaterial,
  type BakeSource,
  type SurfaceSpec,
} from '../world/PhotoAssets'
import { makeRoomForCopy } from '../world/copyRoom'
import { assemble, cutIntoPieces, workingDrawing, type AssemblyUniforms } from '../world/Assembly'
import type { Band } from '../world/cut.worker'
import type { GroundPlan } from '../world/GroundPlan'
import { createFarLand } from '../world/FarLand'
import { PHOTO_TONE, setHour, withAir, type Hour } from '../world/Hour'
import { plantFerns } from '../world/PhotoNature'
import { PhotoSky } from '../world/PhotoSky'
import { plantPalms, type Palm } from '../world/Palms'
import { plantTrees, setWindTime, type TreeKind, type TreePlacement } from '../world/PhotoTrees'
import { PLANT, ScanForest, type Species } from '../world/ScanTrees'

export interface ShotKey {
  t: number
  pos: THREE.Vector3
  look: THREE.Vector3
  fov: number
  /** Share of `portraitPull` that is taken here: 0 where something stands right behind the camera */
  back: number
}

/** Shots are written in the Blender file's axes (X right, Y back, Z up). */
export const shot = (t: number, p: [number, number, number], l: [number, number, number], fov: number, back = 1): ShotKey => ({
  t,
  pos: new THREE.Vector3(p[0], p[2], -p[1]),
  look: new THREE.Vector3(l[0], l[2], -l[1]),
  fov,
  back,
})

export interface Lightmap {
  url: string
  channel: 0 | 1
  /** Brightness stored as 1, for places baked on their own scale */
  range?: number
  /** Second layer that comes on with the lamps of the park */
  late?: { url: string; range: number }
  /** The picture is a plan of the ground: every point finds its light by where it lies */
  plan?: GroundPlan
}

/** `[highest piece, from, to]` in construction time; a negative time leaves that height out */
export type BandSpec = readonly [number, number, number]

/**
 * What a part of a place is called, tied to a point in the Blender file's axes. -1 puts the text on the left. 0 is for
 * a tower: x is the distance from its middle, and the name stays on the edge the visitor sees at the right.
 */
type Name = readonly [string, readonly [number, number, number], (1 | -1 | 0)?]

/** A building that assembles itself while the visitor scrolls through part of the segment */
export interface BuildPlan {
  /** Share of the segment in which it is built; may start before the segment does */
  during: readonly [number, number]
  parts: readonly {
    owners: readonly string[]
    /** Width and height of one piece in metres */
    cell: readonly [number, number]
    bands: readonly BandSpec[]
    /** Draws the structural wall behind the cladding, in brick or cement */
    core?: 'bata' | 'semen'
    /** All materials rise by one height, so nothing on top arrives before what carries it */
    together?: boolean
  }[]
  /** Outlines drawn before anything stands: hard edges longer than `step`, or contours `step` metres apart */
  drawing: readonly { owners: readonly string[]; mode: 'edges' | 'contour'; step: number }[]
  /** How far pieces fly, relative to a single house */
  reach?: number
  /** What each stage stands for */
  labels?: readonly Name[]
}

interface Build {
  plan: BuildPlan
  uniforms: AssemblyUniforms
  drawing: THREE.LineSegments | null
  cores: { mesh: THREE.Mesh; until: number }[]
  progress: number
}

export interface WorldFiles {
  builds?: readonly BuildPlan[]
  /** Names in a place that has no building to go up */
  names?: readonly Name[]
  /** Share of the segment at which the names have gone, before the camera leaves the place */
  namesUntil?: number
  /** How the place is explained; a click on a name leads there */
  tour?: TourPlan
  model: string
  /** `{ species: [x, y, z, turn, scale, share of sun, share of sky, ...] }` in Three.js axes */
  trees: string
  /** Light and air of the place */
  hour: Hour
  shots: ShotKey[]
  lightmaps: Record<string, Lightmap>
  /** Objects whose light is stored in their vertex colours */
  vertexBaked: ReadonlySet<string>
  /** Brightness stored as 1 in the vertex colours, for the hour itself and for the lamps of the park */
  vertexRange?: Readonly<Record<string, readonly [number, number?]>>
  /** Object names that carry a meaning; everything else inherits from its parent */
  owner: RegExp
  /** Hills modelled before the horizon showed the real ones */
  retired?: string
  minHeight: number
}

const LAMPS = /^BYL_(lampu|lampu_kaca)$/

type PlantFile = Partial<Record<Species | Palm, number[]>> & {
  lama?: Partial<Record<TreeKind | 'Pakis', number[]>>
  /** Light of the lamps on every plant: r, g, b from the town, then from the park */
  cahaya?: Partial<Record<Species, number[]>>
}

const smooth = (x: number) => x * x * (3 - 2 * x)

export interface WorldLoading {
  /** Awaited before every heavy step, so the caller can hold them back while something is playing */
  turn?: () => Promise<void>
  /** True while the visitor is still far away: takes longer, but never stops the picture they are looking at */
  gently?: () => boolean
}

/** A place modelled and light-baked in Blender, seen along a fixed camera path under the photographed sky. */
export abstract class BakedWorld {
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  ready = false

  get exposure(): number {
    return this.files.hour.exposure
  }

  protected readonly farGroundY: number = -0.12
  /** Share of the width the picture slides by to clear the caption card; negative moves it right */
  protected readonly captionShift: number = -0.15
  /** How far the visitor may look about here */
  protected readonly look: LookPlace = { left: 180, right: 180, up: 75, down: 60 }
  /** Farmland out to the mountains; off for places closed in by their own terrain */
  protected readonly farGround: boolean = true
  /** How far a narrow phone screen steps back from the subject; 1 keeps the desktop distance */
  protected readonly portraitPull: number = 1
  private stepBack = 1

  private readonly sky: PhotoSky
  protected forest: ScanForest | null = null
  private readonly posCurve: THREE.CatmullRomCurve3
  private readonly lookCurve: THREE.CatmullRomCurve3
  private readonly curPos: THREE.Vector3
  private readonly curLook: THREE.Vector3
  private readonly goalPos = new THREE.Vector3()
  private readonly goalLook = new THREE.Vector3()
  private readonly side = new THREE.Vector3()
  private lastFrame = -1
  private readonly builds: Build[] = []
  private readonly guide: TourCamera | null
  private readonly toRight = new THREE.Vector3()
  private readonly middle = new THREE.Vector3()
  private readonly sides: (1 | -1)[] = []
  /** What the tour has the building do: from where, up to the end of which stage, and since when */
  private staged: { stop: number; from: number; time: number } | null = null

  constructor(
    protected readonly files: WorldFiles,
    protected readonly renderer: THREE.WebGLRenderer,
    protected readonly isMobile: boolean,
  ) {
    const { shots } = files
    this.guide = files.tour ? new TourCamera(files.tour) : null
    this.camera = new THREE.PerspectiveCamera(shots[0].fov, window.innerWidth / window.innerHeight, 0.5, 4200)
    this.posCurve = new THREE.CatmullRomCurve3(shots.map((s) => s.pos), false, 'centripetal')
    this.lookCurve = new THREE.CatmullRomCurve3(shots.map((s) => s.look), false, 'centripetal')
    this.curPos = shots[0].pos.clone()
    this.curLook = shots[0].look.clone()

    const { hour } = files
    this.sky = new PhotoSky(hour)
    // Highlights and relief on baked surfaces, and all the light on the few that are not baked
    const sun = new THREE.DirectionalLight(new THREE.Color().setRGB(...hour.sun), Math.PI)
    sun.position.copy(hour.sunDir).multiplyScalar(200)
    const skyLight = new THREE.HemisphereLight(new THREE.Color().setRGB(...hour.sky), new THREE.Color().setRGB(...hour.ground), Math.PI)
    this.scene.add(sun, skyLight, this.sky.mesh)
  }

  async load({ turn = async () => {}, gently = () => false }: WorldLoading = {}): Promise<void> {
    const [gltf, layoutRaw] = await Promise.all([
      gltfLoader.loadAsync(this.files.model),
      fetch(this.files.trees).then((r) => r.json() as Promise<PlantFile>),
    ])
    for (const plan of this.files.builds ?? []) {
      const centre = new THREE.Vector2()
      this.builds.push({ plan, uniforms: { uBuild: { value: 0 }, uCentre: { value: centre }, uReach: { value: plan.reach ?? 1 } }, drawing: null, cores: [], progress: 0 })
    }
    await turn()
    this.dress(gltf.scene)
    await Promise.all(this.builds.map((b) => this.prepareBuild(b, gltf.scene)))
    this.addHalos(gltf.scene)
    this.scene.add(gltf.scene)
    if (this.farGround) this.scene.add(this.buildFarGround())

    const layout: Partial<Record<TreeKind, TreePlacement[]>> = {}
    const { lama = {}, cahaya, palemA, palemB, palemC, ...scanned } = layoutRaw
    for (const [kind, flat] of Object.entries(lama) as [TreeKind | 'Pakis', number[]][]) {
      const rows: TreePlacement[] = []
      const skip = this.isMobile && kind === 'Pakis' ? 2 : 1
      for (let i = 0; i < flat.length; i += PLANT * skip) {
        rows.push([flat[i], flat[i + 1], flat[i + 2], flat[i + 3], flat[i + 4], flat[i + 5] * 0.55 + flat[i + 6] * 0.45])
      }
      if (kind === 'Pakis') this.scene.add(await plantFerns(rows, 2.1))
      else layout[kind] = rows
    }
    await turn()
    if (Object.keys(layout).length) this.scene.add(await plantTrees(layout, { cell: 60, barkFar: 130 }))
    if (palemA) this.scene.add(await plantPalms({ palemA, palemB, palemC }))
    this.forest = await ScanForest.plant(scanned, this.isMobile, cahaya)
    this.scene.add(this.forest.group)
    await turn()
    this.scene.environment = await this.sky.environment(this.renderer, () => setHour(this.files.hour), this.surroundings())
    this.scene.environmentIntensity = 0.7
    this.onDressed(gltf.scene)

    await turn()
    this.applyShot(0.5, 1)
    await this.compileInTurns(gently)
    await this.compile(this.scene)
    this.ready = true
  }

  private compile(part: THREE.Object3D) {
    // The programs depend on the tone curve; compile() reads it before the first await
    const { toneMapping } = this.renderer
    this.renderer.toneMapping = PHOTO_TONE
    const compiled = this.renderer.compileAsync(part, this.camera, this.scene)
    this.renderer.toneMapping = toneMapping
    return compiled
  }

  /** All programs at once take every core for seconds, and the page stands still that long. Three at a time leave it room. */
  private async compileInTurns(gently: () => boolean) {
    const known = new Set<THREE.Material>()
    const first: THREE.Object3D[] = []
    this.scene.traverse((o) => {
      const { material } = o as Partial<THREE.Mesh>
      if (!material) return
      const fresh = (Array.isArray(material) ? material : [material]).filter((m) => !known.has(m))
      if (fresh.length) first.push(o)
      fresh.forEach((m) => known.add(m))
    })
    const programs = this.renderer.info.programs!
    const running = new Set<Promise<unknown>>()
    for (const o of first) {
      if (!gently()) return
      const before = programs.length
      const compiled = this.compile(o)
      // Most materials share a program that is there already
      if (programs.length === before) continue
      const job: Promise<unknown> = compiled.then(() => running.delete(job))
      running.add(job)
      if (running.size >= 3) await Promise.race(running)
    }
  }

  /**
   * Looks at the place with the pose of another camera until the next update.
   * @param wall only what lies north of this plane across z is drawn
   */
  viewFrom(other: THREE.PerspectiveCamera, elapsed: number, wall?: number) {
    const cam = this.camera
    cam.position.copy(other.position)
    cam.quaternion.copy(other.quaternion)
    cam.fov = other.fov
    cam.aspect = other.aspect
    cam.view = other.view && { ...other.view }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    if (wall !== undefined) cutBefore(cam, wall)
    this.follow(elapsed, wall)
  }

  /** Sky and plants go by where the camera is; for whoever moves it after `update` */
  protected follow(elapsed: number, wall?: number) {
    this.sky.mesh.position.copy(this.camera.position)
    this.forest?.update(this.camera, elapsed, wall)
  }

  /** Called with the camera in place, right before the picture is drawn */
  beforeDraw(_renderer: THREE.WebGLRenderer): void {}
  /** Bright things around the place that only show up in reflections, on a ball of radius 10 */
  protected surroundings(): THREE.Object3D[] {
    return []
  }
  /** Material changes that belong to one place only */
  protected adjust(_name: string, _material: THREE.MeshStandardMaterial): void {}
  /** Called once the model has its final materials */
  protected onDressed(_root: THREE.Object3D): void {}
  protected animate(_elapsed: number, _t: number): void {}
  /** A material of the place's own instead of the shared library */
  protected special(_owner: string, _lm: Lightmap | undefined): THREE.Material | null {
    return null
  }
  /** 1 while the picture has to clear the caption card, 0 once it may use the full screen */
  protected captionEase(_t: number): number {
    return 1
  }

  private dress(root: THREE.Object3D) {
    const cache = new Map<string, THREE.Material>()
    root.updateMatrixWorld(true)
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const owner = this.ownerName(o)
      const matName = (o.material as THREE.Material).name
      o.matrixAutoUpdate = false
      if (owner === this.files.retired) {
        o.visible = false
        return
      }
      const lm = this.files.lightmaps[owner]
      const own = this.special(owner, lm)
      if (own) {
        o.material = own
        return
      }
      const mode = this.lightMode(owner, lm)
      const key = `${matName}|${mode}`
      if (LAMPS.test(matName)) this.lampMeshes.add(o)
      let mat = cache.get(key)
      if (!mat) {
        mat = this.buildMaterial(matName, lm, mode, owner)
        cache.set(key, mat)
      }
      o.material = mat
    })
  }

  private lightMode(owner: string, lm: Lightmap | undefined): string {
    if (lm) return lm.url
    if (!this.files.vertexBaked.has(owner)) return 'live'
    return `vertex${this.files.vertexRange?.[owner] ?? ''}`
  }

  /** Share of a building that stands, 0..1 */
  protected built(index: number): number {
    return this.builds[index]?.progress ?? 1
  }

  /** Share of the street lamps still lit; morning puts them out one by one */
  protected lamps(_t: number): number {
    return this.files.hour.lamps
  }

  /** Cuts one building into pieces, adds its inner walls and traces its working drawing */
  private async prepareBuild(build: Build, root: THREE.Object3D) {
    const meshes = new Map<string, THREE.Mesh[]>()
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const owner = this.ownerName(o)
      const used = build.plan.parts.some((p) => p.owners.includes(owner)) || build.plan.drawing.some((d) => d.owners.includes(owner))
      // Pieces and drawings live in world space
      if (used && !o.userData.placed) {
        o.geometry = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld)
        o.matrixWorld.identity()
        o.matrix.identity()
        o.matrixWorldAutoUpdate = false
        o.userData.placed = true
      }
      meshes.set(owner, [...(meshes.get(owner) ?? []), o])
    })
    const of = (owners: readonly string[]) => owners.flatMap((n) => (meshes.get(n) ?? []).map((mesh) => ({ owner: n, mesh })))

    const drawn = build.plan.drawing.flatMap((d) =>
      of(d.owners).map(({ mesh }) => ({ geometry: mesh.geometry as THREE.BufferGeometry, mode: d.mode, step: d.step })),
    )
    const box = new THREE.Box3()
    for (const { geometry } of drawn) {
      geometry.computeBoundingBox()
      box.union(geometry.boundingBox!)
    }
    build.uniforms.uCentre.value.set((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2)

    const jobs: Promise<void>[] = []
    for (const part of build.plan.parts) {
      const bands: Band[] = part.bands.map(([top, start, end]) => ({ top, start, end }))
      const looks = new Map<string, THREE.Material>()
      let rise: [number, number] | undefined
      if (part.together) {
        const all = new THREE.Box3()
        for (const { mesh } of of(part.owners)) all.union(new THREE.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as THREE.BufferAttribute))
        rise = [all.min.y, all.max.y]
      }
      for (const { owner, mesh } of of(part.owners)) {
        const name = (mesh.material as THREE.Material).name
        const lm = this.files.lightmaps[owner]
        const mode = this.lightMode(owner, lm)
        const key = `${part.core ? '' : name}|${mode}`
        let look = looks.get(key)
        if (!look) {
          look = assemble(this.buildMaterial(part.core ? 'inti' : name, lm, mode, owner) as THREE.MeshStandardMaterial, build.uniforms, part.core)
          looks.set(key, look)
        }
        const material = look
        jobs.push(
          cutIntoPieces(mesh.geometry as THREE.BufferGeometry, [part.cell[0], part.cell[1]], bands, rise).then((g) => {
            const piece = new THREE.Mesh(g, material)
            // Pieces travel outside the finished outline
            piece.frustumCulled = false
            piece.matrixAutoUpdate = false
            this.scene.add(piece)
            if (part.core) build.cores.push({ mesh: piece, until: STAGES[3].end + 0.02 })
            else mesh.visible = false
          }),
        )
      }
    }
    const lines = workingDrawing(drawn, build.uniforms).then((d) => {
      build.drawing = d
      this.scene.add(d)
    })
    await Promise.all([...jobs, lines])
  }

  private readonly spot = new THREE.Vector3()

  /** While a stage is explained the building goes back to where that stage begins, and builds it */
  private stagedProgress(b: Build, dt: number): number | null {
    const stop = this.guide?.stop ?? null
    if (stop === null || !b.plan.labels) {
      if (b.plan.labels) this.staged = null
      return null
    }
    if (this.staged?.stop !== stop) this.staged = { stop, from: b.progress, time: 0 }
    const { start, end } = STAGES[Math.min(stop, STAGES.length - 1)]
    if (calm) return end
    const { smoothstep, lerp } = THREE.MathUtils
    this.staged.time += dt
    const undone = smoothstep(this.staged.time, 0.2, 1.3)
    const done = smoothstep(this.staged.time, 1.4, 4)
    return done > 0 ? lerp(start, end, done) : lerp(this.staged.from, start, undone)
  }

  private updateBuildings(t: number, damp: number, dt: number) {
    let named = false
    for (const b of this.builds) {
      const [from, to] = b.plan.during
      const goal = THREE.MathUtils.clamp((t - from) / (to - from), 0, 1)
      const staged = this.stagedProgress(b, dt)
      b.progress = staged ?? b.progress + (goal - b.progress) * damp
      if (staged === null && Math.abs(goal - b.progress) < 5e-4) b.progress = goal
      b.uniforms.uBuild.value = b.progress
      if (b.drawing) b.drawing.visible = b.progress < 0.99
      for (const c of b.cores) c.mesh.visible = b.progress < c.until
      if (b.plan.labels) {
        this.placeNames(b.plan.labels, t, (i) => THREE.MathUtils.smoothstep(b.progress, STAGES[i].start + 0.03, STAGES[i].start + 0.07))
        named = true
      }
    }
    if (!named && this.files.names) {
      this.placeNames(this.files.names, t, () => 1)
      named = true
    }
    if (!named) callOuts.list = []
    callOuts.tour = named && this.files.tour ? this.files.tour.place : null
    callOuts.stamp++
  }

  /** @param shown how far the name of each stage has come up, 0 to 1 */
  private placeNames(names: readonly Name[], t: number, shown: (i: number) => number) {
    const w = window.innerWidth
    const h = window.innerHeight
    const { smoothstep } = THREE.MathUtils
    const until = this.files.namesUntil ?? 0.92
    const here = this.guide?.on ? 1 : smoothstep(t, 0.03, 0.07) * (1 - smoothstep(t, until - 0.05, until))
    const touring = this.guide?.on ? this.guide : null
    const right = this.toRight.setFromMatrixColumn(this.camera.matrixWorld, 0).setY(0).normalize()
    const middle = this.middle.set(0, 0, 0)
    for (const [, [x, y, z]] of names) middle.add(this.spot.set(x, z, -y).divideScalar(names.length))
    const middleX = this.spot.copy(middle).project(this.camera).x
    callOuts.list = names.map(([text, [x, y, z], beside = 1], i) => {
      if (beside === 0) this.spot.set(right.x * x, z, right.z * x)
      else this.spot.set(x, z, -y)
      let side: 1 | -1 = beside === 0 ? 1 : beside
      let opacity = here * (touring ? 1 : shown(i))
      if (touring && beside !== 0) {
        // Seen from anywhere: a name on the far side steps back
        const { from } = touring
        const depth = ((this.spot.x - middle.x) * from.x + (this.spot.z - middle.z) * from.z) / Math.hypot(from.x, from.z)
        const wide = Math.hypot(this.spot.x - middle.x, this.spot.z - middle.z)
        if (touring.stop !== i && !this.files.tour?.side) opacity *= THREE.MathUtils.lerp(1, 0.32, smoothstep(-depth / Math.max(wide, 3), 0.15, 0.6))
      }
      this.spot.project(this.camera)
      if (touring && beside !== 0) {
        // The word goes outwards, and changes over only when its point is clearly on the other side
        const off = this.spot.x - middleX
        side = Math.abs(off) < 0.04 ? (this.sides[i] ?? 1) : off > 0 ? 1 : -1
        this.sides[i] = side
      }
      const inside = this.spot.z < 1 && Math.abs(this.spot.x) < 0.97 && Math.abs(this.spot.y) < 0.9
      return { text, side, x: (this.spot.x * 0.5 + 0.5) * w, y: (0.5 - this.spot.y * 0.5) * h, opacity: inside ? opacity : 0 }
    })
  }

  private readonly halos: THREE.PointsMaterial[] = []

  /** A soft bloom around every lamp head, seen only when the lamps are on */
  private addHalos(root: THREE.Object3D) {
    const at: THREE.Vector3[] = []
    const v = new THREE.Vector3()
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !this.lampMeshes.has(o)) return
      const p = o.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < p.count; i += 3) {
        v.set(p.getX(i), p.getY(i), p.getZ(i))
        if (Math.hypot(v.x, v.z) < 130 && !at.some((q) => q.distanceToSquared(v) < 2)) at.push(v.clone())
      }
    })
    if (!at.length) return
    const m = new THREE.PointsMaterial({
      map: getMaterials().mistPuff,
      color: new THREE.Color(0.40, 0.215, 0.09),
      size: 3.4,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    })
    this.halos.push(m)
    const points = new THREE.Points(new THREE.BufferGeometry().setFromPoints(at), m)
    points.renderOrder = 4
    this.scene.add(points)
  }

  private readonly lampMeshes = new Set<THREE.Object3D>()

  /** Fills in the light every shared material uses; each world does this right before it draws */
  private applyHour(t: number) {
    setHour(this.files.hour)
    nightfall.value = this.lamps(t)
    for (const h of this.halos) h.opacity = nightfall.value
  }

  private ownerName(o: THREE.Object3D): string {
    let cur: THREE.Object3D | null = o
    while (cur) {
      if (this.files.owner.test(cur.name)) return cur.name
      cur = cur.parent
    }
    return ''
  }

  /** Last touch on a baked material before the air goes over it */
  protected finish(_owner: string, _name: string, m: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    return m
  }

  /** What a surface wears here instead of the shared one of that name */
  protected wear(_name: string): SurfaceSpec | undefined {
    return undefined
  }

  /** A finished, light-baked material under one of the library's names; null uses the library */
  protected surface(_name: string, _lm: Lightmap | undefined): THREE.MeshStandardMaterial | null {
    return null
  }

  private buildMaterial(name: string, lm: Lightmap | undefined, mode: string, owner: string): THREE.Material {
    const own = this.surface(name, lm)
    if (own) return own
    const m = surfaceMaterial(name, this.wear(name))
    this.adjust(name, m)
    const lit = glowOf(name)
    if (mode === 'live') {
      m.envMapIntensity = 0.35
      return withAir(lit ? glowAtNight(m, lit) : m)
    }
    const [range, late] = this.files.vertexRange?.[owner] ?? []
    const src: BakeSource = lm
      ? {
          kind: 'map',
          texture: photoTexture(lm.url, true, false, 4),
          channel: lm.channel,
          range: lm.range,
          late: lm.late && { texture: photoTexture(lm.late.url, true, false, 4), range: lm.late.range },
          plan: lm.plan,
        }
      : { kind: 'vertex', range, late }
    applyBakedLight(m, src)
    return withAir(this.finish(owner, name, lit ? glowAtNight(m, lit) : m))
  }

  /** Fields out to the foot of the mountains, beyond the modelled blocks */
  protected buildFarGround(): THREE.Mesh {
    return createFarLand(this.farGroundY)
  }

  /** Last word on the camera, for places that hold something of their own to go to */
  protected steer(_dt: number, _pointerX: number, _pointerY: number) {}

  private applyShot(t: number, damp: number) {
    const { shots } = this.files
    const last = shots.length - 1
    let i = 0
    while (i < last - 1 && t > shots[i + 1].t) i++
    const a = shots[i]
    const b = shots[i + 1]
    const raw = THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1)
    const u = (i + THREE.MathUtils.lerp(raw, smooth(raw), 0.35)) / last
    this.posCurve.getPoint(u, this.goalPos)
    this.lookCurve.getPoint(u, this.goalLook)
    this.stepBack = THREE.MathUtils.lerp(a.back, b.back, smooth(raw))
    this.curPos.lerp(this.goalPos, damp)
    this.curLook.lerp(this.goalLook, damp)
    return THREE.MathUtils.lerp(a.fov, b.fov, raw)
  }

  update(t: number, elapsed: number, dt: number, pointerX: number, pointerY: number, isPortrait: boolean) {
    const jumped = elapsed - this.lastFrame > 0.4
    this.lastFrame = elapsed
    const damp = jumped ? 1 : 1 - Math.exp(-dt * 5)
    const fov = this.applyShot(t, damp)
    this.applyHour(t)
    setWindTime(elapsed)
    this.animate(elapsed, t)

    const cam = this.camera
    this.side.subVectors(this.curLook, this.curPos).normalize().cross(THREE.Object3D.DEFAULT_UP).normalize()
    const w = window.innerWidth
    const h = window.innerHeight
    const narrow = THREE.MathUtils.clamp((0.85 - w / h) / 0.38, 0, 1)
    const pull = 1 + (this.portraitPull - 1) * this.stepBack * narrow * (1 - 0.7 * t)
    cam.position.copy(this.curPos).sub(this.curLook).multiplyScalar(pull).add(this.curLook)
    cam.position.y = Math.max(cam.position.y, this.curPos.y + (pull - 1) * 2)
    cam.position.addScaledVector(this.side, pointerX * 0.7)
    cam.position.y = Math.max(this.files.minHeight, cam.position.y + pointerY * 0.4)
    cam.lookAt(this.curLook)

    cam.fov = isPortrait ? fov + 14 : fov
    const ease = this.captionEase(t)
    makeRoomForCopy(cam, this.captionShift, ease)
    cam.updateProjectionMatrix()
    lookAround.apply(cam, this.look)
    this.guide?.apply(cam, dt, isPortrait)
    this.steer(dt, pointerX, pointerY)
    cam.updateMatrixWorld()
    this.follow(elapsed)
    this.updateBuildings(t, damp, dt)
  }
}

/** Moves the near plane of a camera onto a wall across z, so that nothing on this side of it is drawn (Lengyel, oblique clipping) */
function cutBefore(cam: THREE.PerspectiveCamera, z: number) {
  const wall = new THREE.Plane(new THREE.Vector3(0, 0, -1), z).applyMatrix4(cam.matrixWorldInverse)
  const e = cam.projectionMatrix.elements
  const cut = new THREE.Vector4(wall.normal.x, wall.normal.y, wall.normal.z, wall.constant)
  const corner = new THREE.Vector4((Math.sign(cut.x) + e[8]) / e[0], (Math.sign(cut.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
  cut.multiplyScalar(2 / cut.dot(corner))
  e[2] = cut.x
  e[6] = cut.y
  e[10] = cut.z + 1
  e[14] = cut.w
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
}
