import type { PerspectiveCamera } from 'three'

/** Widest screen, in pixels, on which the copy keeps to the foot of the picture; ui.css has the same number */
const COPY_AT_FOOT = 1180

/**
 * Moves the picture out of the way of the copy: up a little where that keeps to the foot, aside where it stands next to it.
 * @param beside share of the width on wide screens, negative when the copy is on the left
 * @param ease 0 leaves the picture in the middle
 */
export function makeRoomForCopy(cam: PerspectiveCamera, beside: number, ease = 1) {
  const w = window.innerWidth
  const h = window.innerHeight
  const upright = w <= h
  const foot = upright || w <= COPY_AT_FOOT
  cam.setViewOffset(w, h, foot ? 0 : w * beside * ease, foot ? h * (upright ? 0.08 : 0.015) * ease : 0, w, h)
}
