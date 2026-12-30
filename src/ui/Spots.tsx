import { useEffect, useRef } from 'react'
import { lookAround } from '../engine/lookAround'
import { SPOTS, spotView, type Spot } from '../film/spots'
import { visitorDevice } from '../scenes/room/device'

interface SpotsProps {
  enabled: boolean
  onUse: (spot: Spot) => void
}

/**
 * The things in the places that can be clicked, as real buttons that stand on them. The pointer finds the things by
 * itself: these are for the keyboard and for screen readers, and nothing of them shows but a ring round the one in focus.
 */
export function Spots({ enabled, onUse }: SpotsProps) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!enabled) return
    const html = document.documentElement
    const nodes = Array.from(root.current?.children ?? []) as HTMLButtonElement[]
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      // The copy belongs to the view of the journey; whoever looks elsewhere has the picture to themselves
      html.classList.toggle('is-away', lookAround.away > (html.classList.contains('is-away') ? 0.12 : 0.22))
      const device = visitorDevice()
      SPOTS.forEach((spot, i) => {
        const node = nodes[i]
        const p = spotView.seen.get(spot.id)
        // One way into the computer is enough
        const there = p !== undefined && (spot.door === undefined || spot.door === device)
        if (node.hidden === there) node.hidden = !there
        if (p) node.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`
      })
    }
    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      html.classList.remove('is-away')
      nodes.forEach((n) => (n.hidden = true))
    }
  }, [enabled])

  return (
    <div className="spots" ref={root}>
      {SPOTS.map((spot) => (
        <button key={spot.id} type="button" className="spot" hidden aria-label={spot.hint ? `${spot.label}: ${spot.hint}` : spot.label} onClick={() => onUse(spot)} />
      ))}
    </div>
  )
}
