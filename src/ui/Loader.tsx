import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { loadedShare } from '../engine/loading'

const NAME = ['Alhady', 'Fakhri', 'Algayansyah']
/** Slats of the blind in front of the room; narrow screens show the first five */
const SLATS = [0, 1, 2, 3, 4, 5, 6, 7, 8]

interface LoaderProps {
  /** The 3D scenes behind the loader are ready to be shown */
  ready: boolean
  /** The visitor may go in: the blind opens on the room */
  done: boolean
  /** The whole name is filled */
  onFull: () => void
}

export function Loader({ ready, done, onFull }: LoaderProps) {
  const root = useRef<HTMLDivElement | null>(null)
  const pct = useRef<HTMLSpanElement | null>(null)
  const readyRef = useRef(ready)
  const [full, setFull] = useState(false)
  readyRef.current = ready

  useEffect(() => {
    let raf = 0
    let shown = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const target = readyRef.current ? 1 : loadedShare() * 0.94
      shown += Math.max(0, target - shown) * (1 - Math.exp(-dt * 5.5))
      if (readyRef.current && shown > 0.992) shown = 1
      const words = root.current?.querySelectorAll<HTMLElement>('.loader__word')
      words?.forEach((w, i) => w.style.setProperty('--fill', `${Math.min(1, Math.max(0, shown * NAME.length - i)) * 110}%`))
      if (pct.current) pct.current.textContent = `${Math.round(shown * 100)}%`
      if (shown < 1) raf = requestAnimationFrame(step)
      else setFull(true)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    if (!full) return
    const t = window.setTimeout(onFull, 380)
    return () => window.clearTimeout(t)
  }, [full, onFull])

  return (
    <div
      ref={root}
      className={`loader ${full ? 'is-full' : ''} ${done ? 'is-done' : ''}`}
      role="status"
      aria-label="Memuat portofolio Alhady Fakhri Algayansyah"
      aria-hidden={done}
    >
      <div className="loader__blind" aria-hidden="true">
        {SLATS.map((i) => (
          <i key={i} className="loader__slat" style={{ '--i': i } as CSSProperties} />
        ))}
      </div>
      <div className="loader__inner" aria-hidden="true">
        <p className="loader__name">
          {NAME.map((w) => (
            <span key={w} className="loader__word">
              {w}
            </span>
          ))}
        </p>
        <p className="loader__row">
          <span className="loader__sub">
            Portofolio
          </span>
          <span ref={pct} className="loader__pct">
            0%
          </span>
        </p>
      </div>
    </div>
  )
}
