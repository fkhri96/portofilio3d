/** Longitude over which the sun stands while the map is on screen: from a quarter to eight in the evening to half past ten the next morning */
const SUN_LON = [
  [0, 347],
  [0.3, 236],
  [0.46, 207],
  [0.6, 185],
  [0.84, 146],
  [1, 127.5],
] as const

export function sunLongitude(t: number): number {
  let k = 0
  while (k < SUN_LON.length - 2 && t > SUN_LON[k + 1][0]) k++
  const [t0, a] = SUN_LON[k]
  const [t1, b] = SUN_LON[k + 1]
  return a + (b - a) * Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))
}

/** The same moment on a clock in Boyolali or Padang (UTC+7, noon with the sun over 105 degrees east), to five minutes */
export function mapClock(t: number): string {
  const minutes = (Math.round((((36 + (105 - sunLongitude(t)) / 15) % 24) * 60) / 5) * 5) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}.${String(minutes % 60).padStart(2, '0')}`
}
