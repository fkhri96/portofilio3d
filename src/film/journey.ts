import { useSyncExternalStore } from 'react'

export type SegmentId =
  | 'hero'
  | 'portalIn'
  | 'worldWeb'
  | 'worldAi'
  | 'routeMap'
  | 'kelok9'
  | 'worldRoblox'
  | 'allProjects'
  | 'bridge'
  | 'boyolali'
  | 'roomAbout'
  | 'contact'

export const SEGMENTS: readonly { id: SegmentId; label: string; vh: number; nav?: boolean }[] = [
  { id: 'hero', label: 'Kamar', vh: 120, nav: true },
  { id: 'portalIn', label: 'Masuk', vh: 150, nav: false },
  { id: 'worldWeb', label: 'Boyolali', vh: 260, nav: true },
  { id: 'worldAi', label: 'Simpang 5', vh: 270, nav: true },
  { id: 'routeMap', label: 'Peta 3D', vh: 240, nav: true },
  { id: 'kelok9', label: 'Kelok 9', vh: 250, nav: true },
  { id: 'worldRoblox', label: 'Air Terjun', vh: 182, nav: true },
  { id: 'allProjects', label: 'Semua Proyek', vh: 242, nav: false },
  { id: 'bridge', label: 'Skill Gunung', vh: 340, nav: true },
  { id: 'boyolali', label: 'Jam Gadang', vh: 250, nav: true },
  { id: 'roomAbout', label: 'Tentang', vh: 309, nav: true },
  { id: 'contact', label: 'Kontak', vh: 140, nav: true },
]

export const NAV_SEGMENTS = SEGMENTS.filter((s) => s.nav)

export const TOTAL_VH = SEGMENTS.reduce((sum, s) => sum + s.vh, 0)

export type Range = { start: number; end: number }

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

const RANGES = (() => {
  const map = {} as Record<SegmentId, Range>
  let acc = 0
  for (const s of SEGMENTS) {
    const start = acc / TOTAL_VH
    acc += s.vh
    map[s.id] = { start, end: acc / TOTAL_VH }
  }
  return map
})()

export const segmentRange = (id: SegmentId): Range => RANGES[id]
export const segmentIndex = (id: SegmentId) => SEGMENTS.findIndex((s) => s.id === id)

export const progressOf = (id: SegmentId, local = 0): number => {
  const r = RANGES[id]
  return r.start + (r.end - r.start) * clamp01(local)
}

export function segmentAt(progress: number): { segment: SegmentId; local: number } {
  const p = clamp01(progress)
  const seg = SEGMENTS.find((q) => p < RANGES[q.id].end) ?? SEGMENTS[SEGMENTS.length - 1]
  const r = RANGES[seg.id]
  return {
    segment: seg.id,
    local: clamp01((p - r.start) / Math.max(1e-6, r.end - r.start)),
  }
}

export const WORLD_SEGMENTS = ['worldWeb', 'worldAi', 'worldRoblox'] as const
export type WorldSegmentId = (typeof WORLD_SEGMENTS)[number]

export const WORLD_PHASES = {
  arrive: { start: 0, end: 0.14 },
  build: { start: 0.14, end: 0.62 },
  info: { start: 0.62, end: 0.92 },
  depart: { start: 0.92, end: 1 },
} as const satisfies Record<string, Range>

export const LAYERS = ['ui', 'database', 'backend', 'frontend', 'deploy'] as const
export type LayerId = (typeof LAYERS)[number]

export function layerRange(i: number): Range {
  const { start, end } = WORLD_PHASES.build
  const step = (end - start) / LAYERS.length
  return { start: start + step * i, end: start + step * (i + 1) }
}

export function layerProgress(worldId: WorldSegmentId, p: number, layerIndex: number): number {
  const r = segmentRange(worldId)
  if (p <= r.start) return 0
  if (p >= r.end) return 1
  const local = (p - r.start) / (r.end - r.start)
  const lr = layerRange(layerIndex)
  if (local <= lr.start) return 0
  if (local >= lr.end) return 1
  const t = (local - lr.start) / (lr.end - lr.start)
  return 1 - Math.pow(1 - t, 3)
}

export interface JourneyState {
  progress: number
  segment: SegmentId
  local: number
}

let state: JourneyState = { progress: 0, segment: 'hero', local: 0 }
const listeners = new Set<() => void>()

export const journey = {
  get: (): JourneyState => state,
  setProgress(progress: number) {
    const p = clamp01(progress)
    if (Math.abs(p - state.progress) < 1e-6) return
    state = { progress: p, ...segmentAt(p) }
    for (const fn of listeners) fn()
  },
  subscribe(fn: () => void) {
    listeners.add(fn)
    return () => {
      listeners.delete(fn)
    }
  },
}

export function useJourney<T>(selector: (s: JourneyState) => T): T {
  return useSyncExternalStore(
    journey.subscribe,
    () => selector(state),
    () => selector(state),
  )
}

export interface MusicState {
  playing: boolean
  panelOpen: boolean
}

let musicState: MusicState = { playing: false, panelOpen: false }
const musicListeners = new Set<() => void>()

export const musicBus = {
  get: (): MusicState => musicState,
  set(partial: Partial<MusicState>) {
    musicState = { ...musicState, ...partial }
    for (const fn of musicListeners) fn()
  },
  subscribe(fn: () => void) {
    musicListeners.add(fn)
    return () => {
      musicListeners.delete(fn)
    }
  },
}

export function useMusic<T>(selector: (s: MusicState) => T): T {
  return useSyncExternalStore(
    musicBus.subscribe,
    () => selector(musicState),
    () => selector(musicState),
  )
}
