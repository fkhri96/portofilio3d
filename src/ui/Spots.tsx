import { Move } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { lookAround } from '../engine/lookAround'
import { SPOTS, spotView, type Spot } from '../film/spots'
import { visitorDevice } from '../scenes/room/device'

/** Copy and controls that lie over the picture; no marker shows through them */
const COVERS = '.cap.is-on, .cave-hud.is-on .cave-hud__pill, .nav__bar, .nav__mobile'

interface SpotsProps {
  enabled: boolean
  onUse: (spot: Spot) => void
}

/** The things in the places that can be clicked, as real buttons that stand on them, for the pointer and for the keyboard */
export function Spots({ enabled, onUse }: SpotsProps) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const nodes = Array.from(root.current?.children ?? []) as HTMLButtonElement[]
    let raf = 0
    let covers: DOMRect[] = []
    let looked = 0
    let device = visitorDevice()
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (now - looked > 220) {
        looked = now
        covers = [...document.querySelectorAll(COVERS)].map((n) => n.getBoundingClientRect())
        device = visitorDevice()
      }
      SPOTS.forEach((spot, i) => {
        const node = nodes[i]
        const p = enabled ? spotView.seen.get(spot.id) : undefined
        const free = p && !covers.some((r) => p.x > r.left - 20 && p.x < r.right + 20 && p.y > r.top - 20 && p.y < r.bottom + 20)
        const state = !p || !free ? 'off' : spotView.hot === spot.id ? 'hot' : 'on'
        const elsewhere = spot.door !== undefined && spot.door !== device
        if (node.dataset.state !== state) node.dataset.state = state
        // One way in is enough for the keyboard
        node.tabIndex = state === 'off' || elsewhere ? -1 : 0
        if (spot.door) node.classList.toggle('spot--quiet', elsewhere)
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
          className={`spot ${spot.quiet ? 'spot--quiet' : ''}`}
          data-state="off"
          tabIndex={-1}
          aria-label={spot.hint ? `${spot.label}: ${spot.hint}` : spot.label}
          onClick={() => onUse(spot)}
        >
          <i aria-hidden="true" />
          <span>
            <b>{spot.label}</b>
            {spot.hint && <small>{spot.hint}</small>}
          </span>
        </button>
      ))}
    </div>
  )
}

/** Tells once that the picture can be dragged, and offers the way back to whoever has turned far away */
export function LookHint({ enabled }: { enabled: boolean }) {
  const [shown, setShown] = useState<'hint' | 'back' | null>(null)
  const known = useRef(false)

  useEffect(() => {
    if (!enabled) return setShown(null)
    let ready = 0
    let told = 0
    const root = document.documentElement
    const timer = window.setInterval(() => {
      // The copy belongs to the view of the journey; whoever looks elsewhere has the picture to themselves
      root.classList.toggle('is-away', lookAround.away > (root.classList.contains('is-away') ? 0.12 : 0.22))
      if (lookAround.held && lookAround.away > 0.05) known.current = true
      if (lookAround.free > 0.9 && lookAround.away > 0.9) return setShown('back')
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
  }, [enabled])

  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  return (
    <div className={`look-hint ${shown ? 'is-on' : ''}`} role="status">
      {shown === 'back' ? (
        <button type="button" onClick={() => lookAround.recentre()}>
          Kembali ke arah semula
        </button>
      ) : (
        <p>
          <Move size={17} aria-hidden="true" />
          {touch ? 'Geser ke samping untuk melihat sekeliling' : 'Tahan lalu geser untuk melihat sekeliling'}
        </p>
      )}
    </div>
  )
}
