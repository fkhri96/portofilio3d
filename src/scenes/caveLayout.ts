/** Shared by the cave scene and its caption; the same numbers shaped the rock in Blender (blender/skrip/goa_run.py). */
export const CAVE_LENGTH = 104
export const GATE_FIRST = 20
export const GATE_STEP = 17.5

/** Metres walked at a given share of the segment */
export const caveWalk = (t: number) => -0.5 + t * (CAVE_LENGTH - 1.5)

/** How much of the way to a slab has been walked, 0 to 1, from the one before it */
export const wayToGate = (t: number, i: number) => {
  const there = GATE_FIRST + i * GATE_STEP - 1
  const from = i === 0 ? 0 : there - GATE_STEP
  return Math.max(0, Math.min(1, (caveWalk(t) - from) / (there - from)))
}

/** The slab the visitor is walking toward */
export const gateAhead = (t: number, count: number) =>
  Math.max(0, Math.min(count - 1, Math.ceil((caveWalk(t) - GATE_FIRST + 1) / GATE_STEP)))
