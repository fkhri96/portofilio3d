import { segmentRange, TOTAL_VH } from './journey'

/** The first line of `roomAbout`: from here on the way leads out of the computer */
const START = Math.round(segmentRange('roomAbout').start * TOTAL_VH)
const after = (a: number, b: number) => [START + a, START + b] as const

/**
 * The way out of the computer, counted like ENTRY in hundredths of a screen height scrolled since the top of the page.
 * It spans the last stretch of `boyolali` and the first of `roomAbout`.
 */
export const EXIT = {
  /** From the last view over Bukittinggi up to a dial of Jam Gadang */
  approach: after(-50, 0),
  /** The minute hand turns once and leaves the battery of the mainboard where the dial was */
  sweep: after(1, 27),
  /** Up from the battery and backwards over the board to the glass */
  flight: after(27, 88),
  /** The focus comes back to the display: the board dissolves and the code gets sharp */
  close: after(92, 122),
  /** Back from the glass to the desk */
  desk: after(88, 126),
} as const
