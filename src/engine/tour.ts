import { useSyncExternalStore } from 'react'
import * as THREE from 'three'
import type { TourPlace } from '../film/tours'
import { lookAround } from './lookAround'

const { clamp, degToRad, euclideanModulo, lerp, smootherstep } = THREE.MathUtils

/** Where the camera stands to explain one stop: what it looks at, and from which side, height and distance */
export interface TourView {
  /** Point it looks at, three.js axes */
  at: readonly [number, number, number]
  /** Degrees round the building, 0 from the south (+Z), 90 from the east */
  side: number
  lift: number
  /** Metres */
  away: number
}

/** How a building can be walked round */
export interface TourPlan {
  place: TourPlace
  views: readonly TourView[]
  /** Metres the visitor may come near and go away */
  reach: readonly [number, number]
  /** How many times further away an upright screen has to be, to hold the building in its narrow picture */
  upright: number
  /** Lowest and highest view, degrees */
  lift: readonly [number, number]
  /** Degrees to which the sides are limited where something stands behind; all the way round without */
  side?: readonly [number, number]
  /** Trees and slopes that stand closer in part of the round: `[from, to, below this height, metres]`, degrees */
  tight?: readonly (readonly [number, number, number, number])[]
  /** Slopes the camera climbs over by itself in part of the round: `[from, to, height]`, degrees */
  over?: readonly (readonly [number, number, number])[]
}

/** Which building is being explained, and where in it */
let current: { place: TourPlace; stop: number } | null = null
let turned = false
const listeners = new Set<() => void>()
const tell = () => listeners.forEach((l) => l())

/** The hand of the visitor on the building */
const hand = { side: 0, lift: 0, zoom: 1, held: false, throwing: false, runSide: 0, runLift: 0, touched: 0 }

export const tour = {
  get current() {
    return current
  },
  /** Whether the visitor has found out that a building can be turned */
  get turned() {
    return turned
  },
  open(place: TourPlace, stop: number) {
    current = { place, stop }
    hand.side = hand.lift = hand.runSide = hand.runLift = 0
    hand.zoom = 1
    hand.touched = performance.now()
    tell()
  },
  close() {
    current = null
    tell()
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },

  grab() {
    hand.held = true
    hand.runSide = hand.runLift = 0
    hand.touched = performance.now()
  },
  /** @param dx pixels since the last call, `dt` seconds ago */
  drag(dx: number, dy: number, dt: number) {
    turned = true
    const perPixel = (Math.PI * 1.5) / Math.max(700, window.innerWidth)
    hand.side -= dx * perPixel
    hand.lift += dy * perPixel * 0.8
    const share = 1 - Math.exp(-dt * 18)
    hand.runSide += ((-dx * perPixel) / Math.max(dt, 1e-3) - hand.runSide) * share
    hand.runLift += ((dy * perPixel * 0.8) / Math.max(dt, 1e-3) - hand.runLift) * share
    hand.touched = performance.now()
  },
  release(throwing: boolean) {
    hand.held = false
    if (!throwing) hand.runSide = hand.runLift = 0
    hand.touched = performance.now()
  },
  /** @param by 0.9 comes a tenth closer */
  zoom(by: number) {
    hand.zoom = clamp(hand.zoom * by, 0.3, 3)
    hand.touched = performance.now()
  },
  nudge(side: number, lift: number) {
    hand.side += degToRad(side)
    hand.lift += degToRad(lift)
    hand.touched = performance.now()
  },
}

export const useTour = () => useSyncExternalStore(tour.subscribe, () => current)

/** Visitors who asked their device for less movement are taken there at once, and nothing turns by itself */
export const calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** Seconds the camera is under way to the building and back */
const THERE = 1.7
const BACK = 1.3
const FOV = 46

const wrap = (a: number) => euclideanModulo(a + Math.PI, Math.PI * 2) - Math.PI

/** Takes the camera of a place off the path of the journey, round its building and back */
export class TourCamera {
  /** 0 on the journey, 1 at the building */
  private way = 0
  private shown: TourView | null = null
  /** Which way it turns by itself */
  private drift: 1 | -1 = 1
  private readonly now = { side: 0, lift: 0, away: 1, at: new THREE.Vector3() }
  private readonly goal = { side: 0, lift: 0, away: 1, at: new THREE.Vector3() }
  private readonly arm = new THREE.Vector3()
  private readonly turn = new THREE.Quaternion()
  private readonly before = new THREE.Quaternion()
  private readonly look = new THREE.Matrix4()

  constructor(private readonly plan: TourPlan) {}

  get on() {
    return this.way > 0
  }

  /** The stop of this place that is being explained, or null */
  get stop(): number | null {
    return current?.place === this.plan.place ? current.stop : null
  }

  /** Where the camera is round the building, for whoever wants to know which side of it is in view */
  get from(): THREE.Vector3 {
    return this.arm
  }

  /**
   * @param camera as the journey has placed it; it is moved on from there, and left alone when nothing is explained
   */
  apply(camera: THREE.PerspectiveCamera, dt: number, isPortrait: boolean) {
    const { plan, now, goal } = this
    const { stop } = this
    if (stop === null && this.way === 0) return
    const view = stop === null ? null : plan.views[Math.min(stop, plan.views.length - 1)]
    if (view && view !== this.shown) {
      goal.at.set(...view.at)
      goal.side = degToRad(view.side)
      goal.lift = degToRad(view.lift)
      goal.away = view.away
      hand.side = hand.lift = hand.runSide = hand.runLift = 0
      hand.zoom = 1
      if (this.way === 0) {
        now.at.copy(goal.at)
        Object.assign(now, { side: goal.side, lift: goal.lift, away: goal.away })
      } else now.side = goal.side + wrap(now.side - goal.side)
      this.shown = view
    }
    if (stop === null) this.shown = null
    this.way = clamp(this.way + (stop === null ? -dt / BACK : dt / THERE), 0, 1)
    // Whoever was looking about on the journey finds it looking ahead again on the way back
    if (this.way === 1) lookAround.recentre()
    const e = calm ? (stop === null ? 0 : 1) : smootherstep(this.way, 0, 1)

    if (stop !== null) {
      // What the hand has done since the last picture
      if (!hand.held) {
        hand.side += hand.runSide * dt
        hand.lift += hand.runLift * dt
        const rest = Math.exp(-dt * 3)
        hand.runSide *= rest
        hand.runLift *= rest
        // Nobody touches it: it goes on turning slowly by itself
        if (!calm && this.way === 1 && performance.now() - hand.touched > 3200) goal.side += this.drift * dt * 0.055
      }
      goal.side += hand.side
      goal.lift = clamp(goal.lift + hand.lift, degToRad(plan.lift[0]), degToRad(plan.lift[1]))
      goal.away = clamp(goal.away * hand.zoom, ...plan.reach)
      hand.side = hand.lift = 0
      hand.zoom = 1
      if (plan.side) {
        const [least, most] = plan.side.map(degToRad)
        goal.side = clamp(goal.side, least, most)
        if (goal.side === least) this.drift = 1
        else if (goal.side === most) this.drift = -1
      }
    }
    const narrow = isPortrait ? plan.upright : 1
    const follow = 1 - Math.exp(-dt * (hand.held ? 16 : 3.6))
    now.side += (goal.side - now.side) * follow
    now.lift += (Math.max(goal.lift, this.floor(now.side)) - now.lift) * follow
    now.away += (Math.min(goal.away * narrow, this.room(now.side, now.lift)) - now.away) * follow
    now.at.lerp(goal.at, follow)

    // Both ends as angles round the building, so that the way between them leads round it and not through it
    this.arm.subVectors(camera.position, now.at)
    const away = this.arm.length()
    const lift = Math.asin(clamp(this.arm.y / away, -1, 1))
    const side = now.side + wrap(Math.atan2(this.arm.x, this.arm.z) - now.side)
    // It rises before it goes round, over what stands between, and comes down last on the way back
    const up = 1 - (1 - e) ** 3
    const over = Math.min(0.3, Math.abs(now.side - side) * 0.16) * Math.sin(Math.PI * Math.sqrt(e))
    this.place(lerp(side, now.side, e * e), lerp(lift, now.lift, up) + over, Math.exp(lerp(Math.log(away), Math.log(now.away), lerp(up, e, 0.5))))

    this.before.copy(camera.quaternion)
    camera.position.copy(this.arm).add(now.at)
    this.look.lookAt(camera.position, now.at, THREE.Object3D.DEFAULT_UP)
    camera.quaternion.copy(this.before.slerp(this.turn.setFromRotationMatrix(this.look), e))
    camera.fov = lerp(camera.fov, isPortrait ? FOV + 14 : FOV, e)
    const w = window.innerWidth
    const h = window.innerHeight
    const v = camera.view
    const [x, y] = isPortrait ? [0, h * 0.2] : [-w * Math.min(0.16, 250 / w), 0]
    camera.setViewOffset(w, h, lerp(v?.enabled ? v.offsetX : 0, x, e), lerp(v?.enabled ? v.offsetY : 0, y, e), w, h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  private place(side: number, lift: number, away: number) {
    this.arm.set(Math.cos(lift) * Math.sin(side), Math.sin(lift), Math.cos(lift) * Math.cos(side)).multiplyScalar(away)
  }

  /** Lowest view on this side, rising well before the slope is reached */
  private floor(side: number): number {
    const s = (side * 180) / Math.PI
    let low = 0
    for (const [from, to, height] of this.plan.over ?? []) {
      const middle = (from + to) / 2
      const past = Math.abs(euclideanModulo(s - middle + 180, 360) - 180) - (to - from) / 2
      low = Math.max(low, height * (1 - THREE.MathUtils.smoothstep(past, 0, 32)))
    }
    return degToRad(low)
  }

  /** Metres that are free on this side of the building */
  private room(side: number, lift: number): number {
    const s = euclideanModulo((side * 180) / Math.PI, 360)
    const l = (lift * 180) / Math.PI
    let free = Infinity
    for (const [from, to, below, metres] of this.plan.tight ?? []) {
      const inside = Math.min(s - from, to - s, below - l)
      if (inside > -10) free = Math.min(free, lerp(metres * 1.9, metres, clamp((inside + 10) / 10, 0, 1)))
    }
    return free
  }
}
