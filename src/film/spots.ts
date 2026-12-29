import * as THREE from 'three'
import { PROFILE, projectAt } from '../data/profile'
import { CAVE_LENGTH, GATE_FIRST, GATE_STEP } from '../scenes/caveLayout'
import type { Device } from '../scenes/room/device'
import { ENTRY } from './entry'
import { EXIT } from './exit'
import { segmentRange, TOTAL_VH, type SegmentId } from './journey'

/** The scenes of the director that hold something to click */
export type SpotPlace = 'room' | 'kompleks' | 'simpang' | 'kelok9' | 'waterfall' | 'cave' | 'jamGadang'

export type SpotAction =
  | { project: string }
  | { certificate: string }
  | { link: string }
  /** Travels along the page to a share of a segment, in so many seconds */
  | { go: SegmentId; local: number; seconds: number }
  | { toggle: 'lamp' | 'music' }

/** A thing in a place that can be clicked. Positions are metres in the axes of three.js. */
export interface Spot {
  id: string
  place: SpotPlace
  label: string
  /** What a click does, when the label does not say it */
  hint?: string
  /** Where its marker stands */
  at: THREE.Vector3
  /** The thing itself; without one only the marker can be clicked */
  box?: THREE.Box3
  /** No marker, only a name when the pointer or the keyboard gets there */
  quiet?: boolean
  /** The display through which visitors with such a device go in; only theirs has a marker */
  door?: Device
  /** Stretches of the page in which it can be used, in vh */
  during: readonly (readonly [number, number])[]
  does: SpotAction
}

const along = (id: SegmentId, a: number, b: number) => {
  const { start, end } = segmentRange(id)
  return [(start + (end - start) * a) * TOTAL_VH, (start + (end - start) * b) * TOTAL_VH] as const
}
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const box = (a: [number, number, number], b: [number, number, number]) => new THREE.Box3(v(...a), v(...b))
/** A picture on the wall behind the photos, a finger's breadth deep */
const picture = (left: number, bottom: number, right: number, top: number) => ({
  at: v((left + right) / 2, (bottom + top) / 2, 0.03),
  box: box([left - 0.015, bottom - 0.03, -0.02], [right + 0.015, top + 0.015, 0.04]),
})

const HERO = [0, ENTRY.dive[0] - 14] as const
/** Back in the room, from the first look at the photo wall to the end of the page */
const ENDING = [EXIT.desk[1] + 24, TOTAL_VH] as const
const DETAIL = 'Lihat detail dan gambarnya'
const LAMP = { at: v(1.73, 1.5, 0.3), box: box([1.6, 1.12, -0.13], [2.02, 1.6, 0.43]) }
const MONITOR = { at: v(0.7, 1.125, 0.32), box: box([0.34, 0.92, 0.26], [1.06, 1.33, 0.34]) }

/** Middle of every slate slab in the cave, in the order of `skillGates` */
const SLABS: readonly [number, number, number][] = [[1.19, 1.42, -20.14], [5.33, 1.42, -37.76], [-1.95, 1.42, -54.63], [1.92, 1.42, -72.35], [-2.35, 1.42, -90]]

/** The polaroids and the place each one shows: name, where it lies on the page, and left, bottom, right, top on the wall */
const PHOTOS: readonly [string, SegmentId, number, number, number, number, number][] = [
  ['Jam Gadang', 'boyolali', 0.21, -2.62, 1.68, -2.4, 1.89],
  ['Kelok 9', 'kelok9', 0.35, -2.34, 1.7, -2.12, 1.91],
  ['Air Terjun Baburai', 'worldRoblox', 0.25, -2.06, 1.67, -1.84, 1.88],
  ['Simpang Siaga', 'worldAi', 0.65, -2.49, 1.32, -2.27, 1.53],
  ['Boyolali', 'worldWeb', 0.65, -2.19, 1.3, -1.97, 1.51],
]

const DOORS: readonly [Device, { at: THREE.Vector3; box: THREE.Box3 }][] = [
  ['monitor', MONITOR],
  ['phone', { at: v(0.34, 0.85, 0.61), box: box([0.29, 0.75, 0.52], [0.39, 0.94, 0.64]) }],
  ['laptop', { at: v(1.56, 1.02, 0.29), box: box([1.38, 0.78, 0.12], [1.74, 1.13, 0.46]) }],
]

const project = (place: 'worldWeb' | 'worldAi' | 'kelok9' | 'worldRoblox') => {
  const p = projectAt(place)
  return { id: p.id, label: p.title, hint: DETAIL, does: { project: p.id } } as const
}

export const SPOTS: readonly Spot[] = [
  ...DOORS.map(([door, where]): Spot => ({ id: `masuk-${door}`, place: 'room', label: 'Masuk ke komputer', ...where, door, during: [HERO], does: { go: 'worldWeb', local: 0.12, seconds: 6.5 } })),
  { id: 'lampu', place: 'room', label: 'Lampu meja', hint: 'Nyalakan atau matikan', ...LAMP, quiet: true, during: [HERO, ENDING], does: { toggle: 'lamp' } },

  { ...project('worldWeb'), place: 'kompleks', at: v(6.5, 7.6, 5.2), box: box([-12.6, 0.4, -6], [12.8, 16, 6.4]), during: [[ENTRY.arrival[1] + 24, along('worldWeb', 0, 0.93)[1]]] },
  { ...project('worldAi'), place: 'simpang', at: v(9, 6.2, 1.4), box: box([-9.4, 0.8, -6.2], [16, 10.4, 3.8]), during: [along('worldAi', 0.12, 0.92)] },
  // On the way down one bridge goes out of sight and the next takes its place
  { ...project('kelok9'), place: 'kelok9', at: v(77, 47, -25), during: [along('kelok9', 0.14, 0.67)] },
  { ...project('kelok9'), id: 'ael-store-lengkung', place: 'kelok9', at: v(22, 34, 131), during: [along('kelok9', 0.67, 0.93)] },
  { ...project('worldRoblox'), place: 'waterfall', at: v(0, 7.5, -1.2), box: box([-3.4, 0.2, -3], [3.4, 17, 2.4]), during: [along('worldRoblox', 0.13, 0.7)] },

  ...PROFILE.skillGates.map((gate, i): Spot => {
    const s = GATE_FIRST + i * GATE_STEP
    const at = SLABS[i]
    return {
      id: `papan-${gate.id}`, place: 'cave', label: gate.title, hint: 'Dekati papannya', quiet: true,
      at: v(...at), box: box([at[0] - 1.5, 0.3, at[2] - 1.2], [at[0] + 1.5, 2.6, at[2] + 1.2]),
      during: [along('bridge', 0.1, 0.93)], does: { go: 'bridge', local: (s - 5) / (CAVE_LENGTH - 1.5), seconds: 2.4 },
    }
  }),

  { id: 'jam', place: 'jamGadang', label: 'Keluar lewat jam', at: v(1.9, 19.05, 0), box: box([-2, 17.6, -2], [2, 20.5, 2]), during: [[along('boyolali', 0.52, 1)[0], EXIT.approach[0] + 20]], does: { go: 'roomAbout', local: 0.41, seconds: 8 } },

  { id: 'sertifikat', place: 'room', label: 'Sertifikat SOLID', hint: 'Buka ukuran besar', quiet: true, ...picture(-3.42, 1.35, -2.76, 1.81), during: [HERO, ENDING], does: { certificate: PROFILE.certificates[0].id } },
  ...PHOTOS.map(([label, go, local, ...at], i): Spot => ({ id: `foto-${i}`, place: 'room', label: `Pergi ke ${label}`, quiet: true, ...picture(...at), during: [HERO, ENDING], does: { go, local, seconds: 2.6 } })),
  { id: 'potret', place: 'room', label: 'Alhady Fakhri Algayansyah', hint: 'Buka LinkedIn', quiet: true, ...picture(-1.8, 1.31, -1.46, 1.75), during: [HERO, ENDING], does: { link: PROFILE.contacts.linkedin } },
  { id: 'gramofon', place: 'room', label: 'Gramofon', hint: 'Putar musik', quiet: true, at: v(-2.05, 0.95, 0.3), box: box([-2.3, 0.7, 0], [-1.75, 1.16, 0.5]), during: [HERO, ENDING], does: { toggle: 'music' } },

  { id: 'ulang', place: 'room', label: 'Mulai lagi dari awal', quiet: true, ...MONITOR, during: [ENDING], does: { go: 'hero', local: 0, seconds: 3.2 } },
]

/** Where the spots of the place on the screen are right now; written by the director, read by the buttons over the picture */
export const spotView = {
  /** Pixels from the top left, `null` while a spot is out of sight */
  seen: new Map<string, { x: number; y: number }>(),
  /** The one under the pointer */
  hot: null as string | null,
  stamp: 0,
}

const usable = (spot: Spot, place: string, vh: number) => spot.place === place && spot.during.some(([from, to]) => vh >= from && vh <= to)

const point = new THREE.Vector3()

/** @param camera of the place that has just been drawn */
export function placeSpots(place: string, camera: THREE.PerspectiveCamera, vh: number, open: boolean) {
  const { seen } = spotView
  seen.clear()
  spotView.stamp++
  if (!open) return
  for (const spot of SPOTS) {
    if (!usable(spot, place, vh)) continue
    point.copy(spot.at).project(camera)
    if (point.z > 1 || Math.abs(point.x) > 0.97 || Math.abs(point.y) > 0.95) continue
    seen.set(spot.id, { x: (point.x * 0.5 + 0.5) * window.innerWidth, y: (0.5 - point.y * 0.5) * window.innerHeight })
  }
}

const caster = new THREE.Raycaster()
const pointer = new THREE.Vector2()
const hit = new THREE.Vector3()

/** The thing at a point of the window, if there is one to click */
export function spotUnder(place: string, camera: THREE.PerspectiveCamera, vh: number, x: number, y: number): Spot | null {
  caster.setFromCamera(pointer.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), camera)
  let best: Spot | null = null
  let nearest = Infinity
  for (const spot of SPOTS) {
    if (!spot.box || !usable(spot, place, vh)) continue
    if (!caster.ray.intersectBox(spot.box, hit)) continue
    const d = hit.distanceTo(caster.ray.origin)
    if (d < nearest) {
      nearest = d
      best = spot
    }
  }
  return best
}
