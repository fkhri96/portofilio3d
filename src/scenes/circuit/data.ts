/**
 * The mainboard as blender/skrip/sirkuit.py wrote it, in the axes of the Boyolali file: x east, y north, 3 m for every
 * millimetre. Three.js looks at it with z pointing south.
 */
export interface BoardData {
  /** Copper lines `[width, x0, y0, x1, y1, ...]` */
  jalur: number[][]
  /** Drilled holes `[x, y, radius, 1 when the gold is bare]` */
  via: [number, number, number, number][]
  /** Bare metal under the parts `[x, y, half width, half depth, turn, corner]` */
  pad: number[][]
  /** White print `[half width, x0, y0, x1, y1, ...]` */
  sablon: number[][]
  /** Small lamps that are lit `[x, y, z, colour]` */
  lampu: [number, number, number, 'hijau' | 'amber'][]
  /** Small parts by kind: `[x, y, z, turn, sx, sy, sz, shade 0..1]` */
  benda: Record<string, number[][]>
  /** Their light, base64: top, +x, -x, +y, -y, each from above and through the slots */
  terang: Record<string, string>
  /** Brightness that is stored as 1 */
  skala: { atas: number; celah: number; titik: number; pano: number }
}

/** The board, metres */
export const BOARD = { west: -190, south: -540, width: 420, depth: 409 }

/** Steel wall of the case north of the board: its two faces, the middle of the slot that leads out, and how the slots are laid out */
export const WALL = { inner: 125, outer: 122.6, x: 22.35, pitch: 14, half: 4.45, row: 52, tall: 42, foot: -6, rows: 3 }
