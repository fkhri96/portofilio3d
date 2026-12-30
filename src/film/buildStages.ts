import type { SegmentId } from './journey'
import type { TourPlace } from './tours'

/** Five passages of one building, as shares of its construction time */
export const STAGES = [
  { start: 0, end: 0.2 },
  { start: 0.2, end: 0.4 },
  { start: 0.4, end: 0.62 },
  { start: 0.62, end: 0.84 },
  { start: 0.84, end: 1 },
] as const

/** Flight time of one piece as a share of the whole construction */
export const FLIGHT = 0.055

/** Share of each segment in which its main building goes up; the scene and the caption read the same numbers */
export const BUILD_WINDOW = {
  worldWeb: [0.22, 0.72],
  worldAi: [0.0, 0.64],
  kelok9: [0.05, 0.6],
  boyolali: [-0.017, 0.504],
} as const satisfies Partial<Record<SegmentId, readonly [number, number]>>

export const buildProgress = (segment: keyof typeof BUILD_WINDOW, local: number) => {
  const [a, b] = BUILD_WINDOW[segment]
  return Math.max(0, Math.min(1, (local - a) / (b - a)))
}

export const stageAt = (progress: number) => {
  const i = STAGES.findIndex((s) => progress < s.end)
  return i < 0 ? STAGES.length - 1 : i
}

export const stageShare = (progress: number, stage: number) =>
  Math.max(0, Math.min(1, (progress - STAGES[stage].start) / (STAGES[stage].end - STAGES[stage].start)))

/** Screen positions of the call-outs, written by the 3D scene every frame and read by the DOM layer */
export interface CallOut {
  text: string
  x: number
  y: number
  /** -1 puts the text to the left of its point */
  side: 1 | -1
  opacity: number
}
export const callOuts: {
  list: CallOut[]
  stamp: number
  /** The tour a click on one of them opens, at the stop of the same number; none for names that only point */
  tour: TourPlace | null
} = { list: [], stamp: 0, tour: null }
