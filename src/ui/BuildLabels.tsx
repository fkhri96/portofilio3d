import { useEffect, useRef } from 'react'
import { tour } from '../engine/tour'
import { callOuts } from '../film/buildStages'
import { watchCovers } from './covers'

const MAX = 5
/** Pixels from the point on the building to the word, sideways and up, at the shortest line */
const ASIDE = 23
const UP = 25

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}
const meet = (a: Box, b: Box, gap: number) =>
  a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap

/** Names on a building, tied by a thin line to the part they belong to. A click on one has that part explained. */
export function BuildLabels() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const nodes = Array.from(root.current?.children ?? []) as HTMLButtonElement[]
    const texts = nodes.map((n) => n.querySelector('b')!)
    // Not in the JSX: React would go on swallowing the clicks after the name has come up
    nodes.forEach((n) => (n.disabled = true))
    const covers = watchCovers()
    const sizes = nodes.map(() => ({ w: 0, h: 0 }))
    const reach = nodes.map(() => 1)
    let raf = 0
    let seen = -1
    let quiet = 0
    let measured = 0

    const draw = (time: number) => {
      raf = requestAnimationFrame(draw)
      // A scene that no longer writes has left the screen
      quiet = callOuts.stamp === seen ? quiet + 1 : 0
      seen = callOuts.stamp
      const list = quiet > 3 ? [] : callOuts.list
      const covered = list.length ? covers(time) : []
      const measure = time - measured > 500
      if (measure) measured = time
      const edge = document.documentElement.clientWidth - 12
      const taken: Box[] = []

      // From the lowest name up: each goes on a longer line until it is clear of the ones below it
      const order = nodes.map((_, i) => i).sort((a, b) => (list[b]?.y ?? 0) - (list[a]?.y ?? 0))
      for (const i of order) {
        const node = nodes[i]
        const c = list[i]
        if (!c || c.opacity <= 0.01) {
          node.style.opacity = '0'
          if (!node.disabled) node.disabled = true
          continue
        }
        const fresh = texts[i].textContent !== c.text
        if (fresh) texts[i].textContent = c.text
        if (fresh || measure) sizes[i] = { w: texts[i].offsetWidth, h: texts[i].offsetHeight }
        const { w, h } = sizes[i]
        const box = (side: number, far: number): Box => {
          const left = side > 0 ? c.x + ASIDE * far : c.x - ASIDE * far - w
          return { left, right: left + w, top: c.y - UP * far - h, bottom: c.y - UP * far }
        }
        const side = c.side > 0 && box(1, 1).right > edge ? -1 : c.side < 0 && box(-1, 1).left < 10 ? 1 : c.side
        const now = tour.current?.stop === i
        // The one that is being explained stands well clear of the building
        let far = now ? 1.6 : 1
        while (far < 4 && taken.some((r) => meet(box(side, far), r, 4))) far += 0.25
        reach[i] += (far - reach[i]) * 0.16
        const word = box(side, reach[i])
        taken.push(box(side, far))

        const opacity = covered.some((r) => meet(word, r, 6)) ? 0 : c.opacity
        const leads = opacity > 0.25 && callOuts.tour !== null
        if (node.disabled === leads) node.disabled = !leads
        node.style.opacity = opacity.toFixed(3)
        node.style.setProperty('--reach', reach[i].toFixed(3))
        // A long name on a narrow screen moves along its line rather than over the edge
        const slide = word.left < 10 ? 10 - word.left : word.right > edge ? edge - word.right : 0
        node.style.setProperty('--slide', `${slide.toFixed(1)}px`)
        node.dataset.side = side < 0 ? 'left' : 'right'
        node.toggleAttribute('data-now', now)
        node.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="callouts" ref={root}>
      {Array.from({ length: MAX }, (_, i) => (
        <button key={i} type="button" className="callout" onClick={() => callOuts.tour && tour.open(callOuts.tour, i)}>
          <i aria-hidden="true" />
          <b />
        </button>
      ))}
    </div>
  )
}
