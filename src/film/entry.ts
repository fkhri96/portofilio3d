/**
 * The way into the computer, in hundredths of a screen height scrolled since the top of the page.
 * It spans `hero`, `portalIn` and the first stretch of `worldWeb`.
 */
export const ENTRY = {
  /** From the desk to the glass, faster and faster */
  dive: [86, 172],
  /** The command is typed and answered */
  command: [90, 134],
  /** The focus goes from the display into the depth: the code dissolves and the mainboard behind the glass gets sharp */
  clear: [136, 166],
  /** Over the board, from the glass to the first picture of Boyolali */
  flight: [172, 270],
  /** Boyolali itself takes the place of the light in the slots of the case */
  outside: [232, 246],
  /** What lies outside the slots is far too bright for an eye that is used to the dark case, until it comes closer */
  adapt: [222, 260],
  /** The eyes get used to the daylight, half of it after the camera has come out of the case */
  arrival: [250, 282],
} as const

/** Way through one part of the entry, 0 before it and 1 after it */
export const through = ([from, to]: readonly [number, number], vh: number) => Math.max(0, Math.min(1, (vh - from) / (to - from)))
