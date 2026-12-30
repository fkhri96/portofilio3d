/** Copy and controls that lie over the picture; no name in it shows through them */
const COVERS =
  'html:not(.is-away):not(.is-touring) .cap.is-on, .cave-hud.is-on .cave-hud__pill, .nav__bar, .nav__mobile, .tour.is-on'

/** @returns a look-up of where they are, asked in every picture but measured only a few times a second */
export function watchCovers(): (now: number) => readonly DOMRect[] {
  let rects: DOMRect[] = []
  let looked = -Infinity
  return (now) => {
    if (now - looked > 220) {
      looked = now
      rects = [...document.querySelectorAll(COVERS)].map((n) => n.getBoundingClientRect())
    }
    return rects
  }
}
