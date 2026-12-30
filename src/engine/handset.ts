import { useSyncExternalStore } from 'react'
import { PROFILE } from '../data/profile'
import { calm } from './tour'

const LAST = PROFILE.projects.length - 1
/** How fast the row settles once it has been let go, 1/s */
const SETTLE = 8.5

let index = 0
/** Phones per second at which the row moves */
let speed = 0
let held = false
/** The one that stood in front when the visitor took hold of the row */
let from = 0
const listeners = new Set<() => void>()

const within = (i: number) => Math.max(0, Math.min(LAST, i))
const say = (i: number) => {
  if (i === index) return
  index = i
  listeners.forEach((l) => l())
}

/** The row of phones at the pool, one for every project: which one stands in front, and where the visitor has pushed it */
export const handset = {
  /** Number of the project in front */
  get index() {
    return index
  },
  show(i: number) {
    say(within(i))
  },
  subscribe(l: () => void) {
    listeners.add(l)
    return () => listeners.delete(l)
  },

  /** 0 on the journey, 1 while the camera stands before the row; written by the scene */
  near: 0,
  /** Pixels from one phone to the next; written by the scene */
  pitch: 400,
  /** Where the row is, counted in phones: 1.5 is halfway between the second and the third */
  pos: 0,

  grab() {
    held = true
    from = index
    speed = 0
  },
  /** @param dx pixels since the last call, `dt` seconds ago */
  drag(dx: number, _dy: number, dt: number) {
    const by = -dx / handset.pitch
    const to = handset.pos + by
    // There is nothing beyond the ends, and it feels like that
    handset.pos += to < 0 || to > LAST ? by * 0.3 : by
    speed += (by / Math.max(dt, 1e-3) - speed) * (1 - Math.exp(-dt * 20))
    say(within(Math.round(handset.pos)))
  },
  release(throwing: boolean) {
    if (!held) return
    held = false
    if (!throwing) speed = 0
    const to = within(Math.round(handset.pos + speed * 0.18))
    // A short flick or a fifth of the way is enough for the next one
    const way = Math.abs(speed) > 1 ? speed : handset.pos - from
    handset.show(to === from && Math.abs(way) > 0.2 ? from + Math.sign(way) : to)
  },
  /** One step with the arrow keys; like the view, the row goes the other way */
  nudge(side: number, _lift: number) {
    handset.show(index - Math.sign(side))
  },

  /** Once per picture: the row runs on and comes to rest with one phone in front */
  update(dt: number) {
    if (held) return
    const off = handset.pos - index
    if (handset.near === 0 || calm || (Math.abs(off) < 1e-4 && Math.abs(speed) < 1e-3)) {
      handset.pos = index
      speed = 0
      return
    }
    const t = (speed + SETTLE * off) * dt
    const e = Math.exp(-SETTLE * dt)
    handset.pos = index + (off + t) * e
    speed = (speed - SETTLE * t) * e
  },
}

export const useHandset = () => useSyncExternalStore(handset.subscribe, () => index)
