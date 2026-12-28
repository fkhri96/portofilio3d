import { useEffect, useRef } from 'react'
import { callOuts } from '../film/buildStages'

const MAX = 5

/** Names of the building stages, tied by a thin line to the part of the building they belong to */
export function BuildLabels() {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const nodes = Array.from(root.current?.children ?? []) as HTMLElement[]
    const texts = nodes.map((n) => n.querySelector('b')!)
    let raf = 0
    let seen = -1
    let quiet = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      // A scene that no longer writes has left the screen
      quiet = callOuts.stamp === seen ? quiet + 1 : 0
      seen = callOuts.stamp
      nodes.forEach((node, i) => {
        const c = quiet > 3 ? undefined : callOuts.list[i]
        const show = c && c.opacity > 0.01
        node.style.opacity = show ? c.opacity.toFixed(3) : '0'
        if (!show) return
        if (texts[i].textContent !== c.text) texts[i].textContent = c.text
        node.dataset.side = c.side < 0 ? 'left' : 'right'
        node.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, 0)`
      })
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="callouts" ref={root} aria-hidden="true">
      {Array.from({ length: MAX }, (_, i) => (
        <span key={i} className="callout">
          <i />
          <b />
        </span>
      ))}
    </div>
  )
}
