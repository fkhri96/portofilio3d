import type { CloudLook } from '../world/CloudPass'
import { segmentRange, type SegmentId } from './journey'

/** How one place gives way to the next: the cloud closes over the last stretch of `from` and opens over the first of `to` */
interface Crossing {
  from: SegmentId
  leave: number
  to: SegmentId
  arrive: number
  before: CloudLook
  after: CloudLook
  /** 1 when the way leads through falling water */
  fall?: number
}

/** Moon above, street lamps below */
const NIGHT: CloudLook = { light: '#4a5670', shade: '#121927', below: '#3a2612' }

const CROSSINGS: readonly Crossing[] = [
  // Up into the evening cloud over Boyolali, out of it two and a half hours later
  { from: 'worldWeb', leave: 0.92, to: 'worldAi', arrive: 0.1, before: { light: '#ffe3c2', shade: '#8f9db3' }, after: NIGHT },
  { from: 'worldAi', leave: 0.92, to: 'routeMap', arrive: 0.09, before: NIGHT, after: { light: '#333f5c', shade: '#0a0f1b', below: '#2a1b0d' } },
  { from: 'routeMap', leave: 0.92, to: 'kelok9', arrive: 0.1, before: { light: '#fff4e4', shade: '#9db2c8' }, after: { light: '#f6f3ea', shade: '#a9bac6' } },
  { from: 'kelok9', leave: 0.935, to: 'worldRoblox', arrive: 0.143, before: { light: '#f3f4ee', shade: '#aebfc6' }, after: { light: '#f8f0df', shade: '#9fb4b2' } },
  { from: 'allProjects', leave: 0.876, to: 'bridge', arrive: 0.06, before: { light: '#f4fbf9', shade: '#86adac' }, after: { light: '#38585a', shade: '#071012' }, fall: 1 },
  { from: 'bridge', leave: 0.94, to: 'boyolali', arrive: 0.076, before: { light: '#9aa1bf', shade: '#3b4260' }, after: { light: '#7d86a8', shade: '#2d3450', below: '#2c1c10' } },
]

export interface Passage {
  amount: number
  /** 0 when the first wisp appears, 0.5 at the change of place, 1 when the view is clear */
  passed: number
  crossing: Crossing
}

export function passageAt(progress: number): Passage | null {
  for (const crossing of CROSSINGS) {
    const a = segmentRange(crossing.from)
    const b = segmentRange(crossing.to)
    const start = a.start + (a.end - a.start) * crossing.leave
    const end = b.start + (b.end - b.start) * crossing.arrive
    if (progress <= start || progress >= end) continue
    const before = progress < a.end
    const x = before ? (progress - start) / (a.end - start) : (end - progress) / (end - a.end)
    // Closes slowly at first and is shut a little before the change
    const amount = Math.min(1, x * 1.12)
    return { amount: amount * amount * (3 - 2 * amount), passed: before ? x * 0.5 : 1 - x * 0.5, crossing }
  }
  return null
}
