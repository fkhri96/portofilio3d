import { MousePointerClick, Move } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lookAround } from '../engine/lookAround'
import { tour } from '../engine/tour'
import { SPOTS, spotView, type Spot } from '../film/spots'
import { visitorDevice } from '../scenes/room/device'
import { watchCovers } from './covers'

interface SpotsProps {
  enabled: boolean
  onUse: (spot: Spot) => void
}

/** The things in the places that can be clicked, as real buttons that stand on them, for the pointer and for the keyboard */
export function Spots({ enabled, onUse }: SpotsProps) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const nodes = Array.from(root.current?.children ?? []) as HTMLButtonElement[]
    const covers = watchCovers()
    let raf = 0
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      const covered = covers(now)
      const device = visitorDevice()
      SPOTS.forEach((spot, i) => {
        const node = nodes[i]
        const p = enabled ? spotView.seen.get(spot.id) : undefined
        const free = p && !covered.some((r) => p.x > r.left - 20 && p.x < r.right + 20 && p.y > r.top - 20 && p.y < r.bottom + 20)
        const state = !p || !free ? 'off' : spotView.hot === spot.id ? 'hot' : 'on'
        const elsewhere = spot.door !== undefined && spot.door !== device
        if (node.dataset.state !== state) node.dataset.state = state
        // One way in is enough for the keyboard
        node.tabIndex = state === 'off' || elsewhere ? -1 : 0
        if (!p) return
        node.dataset.side = p.x > window.innerWidth - 230 ? 'left' : 'right'
        node.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`
      })
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [enabled])

  return (
    <div className="spots" ref={root}>
      {SPOTS.map((spot) => (
        <button
          key={spot.id}
          type="button"
          className="spot"
          data-state="off"
          tabIndex={-1}
          aria-label={spot.hint ? `${spot.label}: ${spot.hint}` : spot.label}
          onClick={() => onUse(spot)}
        >
          <span>
            <b>{spot.label}</b>
            {spot.hint && <small>{spot.hint}</small>}
          </span>
        </button>
      ))}
    </div>
  )
}

/** For a mouse, and for a finger */
const HINTS = {
  hint: ['Tahan lalu geser untuk melihat sekeliling', 'Geser ke samping untuk melihat sekeliling'],
  names: ['Klik nama di bangunannya untuk tur 3D', 'Ketuk nama di bangunannya untuk tur 3D'],
  turn: ['Tahan lalu geser untuk memutar, roda mouse untuk mendekat', 'Geser untuk memutar, cubit untuk mendekat'],
} as const

/** Tells once what the picture can do, and offers the way back to whoever has turned far away */
export function LookHint({ enabled, touring }: { enabled: boolean; touring: boolean }) {
  const [shown, setShown] = useState<keyof typeof HINTS | 'back' | null>(null)
  // The words stay while the hint fades out
  const last = useRef<keyof typeof HINTS | 'back'>('hint')
  if (shown) last.current = shown
  const words = last.current
  const known = useRef(false)
  const toured = useRef(false)

  useEffect(() => {
    if (!enabled) return setShown(null)
    let ready = 0
    let told = 0
    let named = 0
    let turns = 0
    const root = document.documentElement
    const timer = window.setInterval(() => {
      if (touring) {
        toured.current = true
        // Once the camera has arrived
        return setShown(!tour.turned && ++turns > 18 && turns < 75 ? 'turn' : null)
      }
      // The copy belongs to the view of the journey; whoever looks elsewhere has the picture to themselves
      root.classList.toggle('is-away', lookAround.away > (root.classList.contains('is-away') ? 0.12 : 0.22))
      if (lookAround.held && lookAround.away > 0.05) known.current = true
      if (lookAround.free > 0.9 && lookAround.away > 0.9) return setShown('back')
      if (lookAround.free > 0.9 && !toured.current && document.querySelector('.callout:enabled') && named < 75) {
        named++
        return setShown('names')
      }
      if (lookAround.free > 0.9 && !known.current && told < 80) {
        // Not before the opening has played
        if (++ready > 36) {
          told++
          return setShown('hint')
        }
      }
      setShown(null)
    }, 120)
    return () => {
      window.clearInterval(timer)
      root.classList.remove('is-away')
    }
  }, [enabled, touring])

  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return (
    <div className={`look-hint ${shown ? 'is-on' : ''}`} role="status">
      {words === 'back' ? (
        <button type="button" tabIndex={shown ? 0 : -1} onClick={() => lookAround.recentre()}>
          Kembali ke arah semula
        </button>
      ) : (
        <p>
          {words === 'names' ? <MousePointerClick size={17} aria-hidden="true" /> : <Move size={17} aria-hidden="true" />}
          {HINTS[words][touch ? 1 : 0]}
        </p>
      )}
    </div>
  )
}
