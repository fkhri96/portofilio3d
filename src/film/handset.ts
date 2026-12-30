import * as THREE from 'three'
import { PROFILE } from '../data/profile'
import { segmentRange, TOTAL_VH } from './journey'

/** The first project comes up with the phone; the last one stays until the camera leaves */
const FIRST = 50
const AWAY = 162

/**
 * The row of phones at the pool, in vh from the start of `allProjects`: the camera comes down to the stone, the phones rise
 * out of it, one project after the other moves to the front, and the way goes on past them and through the falls.
 */
export const HANDSET = {
  near: [0, 46],
  /** They come up one after the other, while the camera is still on its way */
  rise: [17, 47],
  first: FIRST,
  /** What every project has to itself */
  step: (AWAY - FIRST) / PROFILE.projects.length,
  away: [AWAY, 204],
  end: 242,
} as const

const { clamp, lerp, smoothstep } = THREE.MathUtils

/** Where the visitor is in this stretch; negative before it */
export const handsetVh = (progress: number) => (progress - segmentRange('allProjects').start) * TOTAL_VH

/** How near the camera has come to the row, 0 on the journey and 1 in front of it */
export const nearHandset = (s: number) => smoothstep(s, ...HANDSET.near) * (1 - smoothstep(s, ...HANDSET.away))

/** The project the page has scrolled to */
export const projectAhead = (s: number, count: number) => clamp(Math.floor((s - HANDSET.first) / HANDSET.step), 0, count - 1)

/**
 * The journey through the falls was laid out for a page without the phone; this is where it stands on that way (0 to 1).
 * It waits above the pool until the phone has been passed, and joins in again closer to the water.
 */
export const poolTime = (s: number, before: number) => {
  if (s < 0) return 0.7 * (1 + s / before)
  return s < HANDSET.away[0] ? 0.7 : lerp(0.8, 1, (s - HANDSET.away[0]) / (HANDSET.end - HANDSET.away[0]))
}
