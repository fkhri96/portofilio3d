/**
 * The way into the computer, in hundredths of a screen height scrolled since the top of the page.
 * It spans `hero`, `portalIn` and the first stretch of `worldWeb`.
 */
export const ENTRY = {
  /** From the desk to the glass, faster and faster */
  dive: [86, 172],
  /** The command is typed and answered */
  command: [90, 134],
  /** The dark of the editor clears and leaves the words standing in front of the circuit board */
  clear: [136, 154],
  /** The words part, some near and some far; not before they have all come off the glass, or they would be seen twice */
  spread: [151, 182],
  /** Over the board, from the glass to the first picture of Boyolali */
  flight: [172, 270],
  /** The outline of the gate is drawn and its arch opens */
  arch: [236, 258],
  /** Boyolali spreads from the arch over the board and the whole picture */
  arrival: [252, 282],
} as const

/** Way through one part of the entry, 0 before it and 1 after it */
export const through = ([from, to]: readonly [number, number], vh: number) => Math.max(0, Math.min(1, (vh - from) / (to - from)))
