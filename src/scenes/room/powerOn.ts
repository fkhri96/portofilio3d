/** Moments after the blind begins to open, and how bright a lamp is then */
type Keys = readonly (readonly [seconds: number, level: number])[]

/**
 * How the room comes on: first the displays, then the strip under the shelf, then the desk lamp, each with the stutter
 * of a lamp that is catching. No more than three flashes fall within any one second, the limit for people who are
 * sensitive to them (WCAG 2.3.1).
 */
const DISPLAYS: Keys = [[1.0, 0], [1.05, 0.55], [1.13, 0.16], [1.5, 1]]
const SHELF: Keys = [[1.95, 0], [1.98, 0.75], [2.07, 0.7], [2.1, 0], [2.28, 0], [2.31, 0.5], [2.41, 0.36], [2.8, 1]]
const LAMP: Keys = [[2.67, 0], [2.7, 0.85], [2.79, 0.8], [2.82, 0], [2.95, 0], [2.98, 0.95], [3.07, 0.9], [3.1, 0.06], [3.2, 0.06], [3.55, 1]]

/** The lamp when someone switches it on later: it catches after one stutter */
const SWITCH: Keys = [[0, 0], [0.03, 0.75], [0.09, 0.7], [0.12, 0.05], [0.2, 0.05], [0.24, 0.85], [0.4, 1]]

/** Seconds until everything is on for good */
export const POWER_ON_SECONDS = 3.6

const at = (keys: Keys, t: number) => {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [to, level] = keys[i]
    if (t < to) {
      const [from, before] = keys[i - 1]
      return before + ((level - before) * (t - from)) / (to - from)
    }
  }
  return 1
}

/** Brightness of shelf strip, desk lamp and displays, `t` seconds after the start */
export const powerAt = (t: number): [number, number, number] => [at(SHELF, t), at(LAMP, t), at(DISPLAYS, t)]

/** Brightness of the lamp, `t` seconds after it was switched on by hand */
export const switchedAt = (t: number) => at(SWITCH, t)
