export type Device = 'monitor' | 'laptop' | 'phone'

/** Which display on the desk stands in for the one the visitor is holding */
export function visitorDevice(): Device {
  const w = window.innerWidth
  const h = window.innerHeight
  const short = Math.min(w, h)
  const long = Math.max(w, h)
  if (short < 600) return w <= h ? 'phone' : 'monitor'
  if (w <= h) return w <= 1100 ? 'laptop' : 'monitor'
  return long <= 1400 && window.matchMedia('(pointer: coarse)').matches ? 'laptop' : 'monitor'
}
