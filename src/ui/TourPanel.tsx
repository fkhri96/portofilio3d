import { ArrowLeft, ArrowRight, ExternalLink, Images, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { tour, useTour } from '../engine/tour'
import { TOURS } from '../film/tours'

/** What the tour round a building says about the part it has come to, and the way on to the others */
export function TourPanel({ onOpenProject }: { onOpenProject: (id: string) => void }) {
  const at = useTour()
  // The words stay while the panel fades out
  const last = useRef(at)
  if (at) last.current = at
  const shown = at ?? last.current
  const close = useRef<HTMLButtonElement>(null)
  const steps = useRef<HTMLDivElement>(null)
  const open = at !== null

  useEffect(() => {
    if (!open) return
    const before = document.activeElement as HTMLElement | null
    close.current?.focus({ preventScroll: true })
    return () => before?.focus?.({ preventScroll: true })
  }, [open])

  // On a narrow screen the names of the parts run on past its edge
  useEffect(() => {
    const row = steps.current
    const now = row?.querySelector<HTMLElement>('.is-now')
    if (row && now) row.scrollTo({ left: now.offsetLeft - row.offsetLeft - (row.clientWidth - now.offsetWidth) / 2, behavior: 'smooth' })
  }, [at])

  if (!shown) return null
  const { title, stops, project } = TOURS[shown.place]
  const stop = stops[Math.min(shown.stop, stops.length - 1)]
  const go = (i: number) => tour.open(shown.place, i)

  return (
    <section className={`tour ${open ? 'is-on' : ''}`} role="dialog" aria-label={`Tur 3D: ${title}`} aria-hidden={!open}>
      <div className="tour__body">
        <div className="tour__head">
          <div className="tour__name" key={`${shown.place}-${shown.stop}`}>
            <p className="clear-eyebrow">{title}</p>
            <h2 className="clear-title clear-title--md">{stop.name}</h2>
          </div>
          <button ref={close} type="button" className="icon-btn" onClick={() => tour.close()} aria-label="Tutup tur">
            <X size={20} />
          </button>
        </div>

        <div className="tour__stop" key={`${shown.place}-${shown.stop}`} aria-live="polite" data-lenis-prevent>
          {stop.title !== stop.name && <h3>{stop.title}</h3>}
          <p>{stop.text}</p>
          {stop.detail && <p className="tour__detail">{stop.detail}</p>}
          {stop.shot && <img src={stop.shot.src} alt={stop.shot.caption} width={640} height={360} />}
        </div>

        <div className="tour__steps" ref={steps}>
          {stops.map((s, i) => (
            <button key={s.name} type="button" className={i === shown.stop ? 'is-now' : ''} aria-current={i === shown.stop ? 'step' : undefined} onClick={() => go(i)}>
              {s.name}
            </button>
          ))}
        </div>

        <div className="tour__go">
          <div className="btn-row">
            <button type="button" className="btn btn--ghost" disabled={shown.stop === 0} onClick={() => go(shown.stop - 1)} aria-label="Bagian sebelumnya">
              <ArrowLeft size={17} />
            </button>
            {shown.stop < stops.length - 1 ? (
              <button type="button" className="btn btn--primary" onClick={() => go(shown.stop + 1)}>
                {stops[shown.stop + 1].name} <ArrowRight size={16} />
              </button>
            ) : (
              <button type="button" className="btn btn--primary" onClick={() => tour.close()}>
                Selesai
              </button>
            )}
          </div>
          {project && (
            <div className="btn-row">
              <button type="button" className="btn btn--ghost" onClick={() => onOpenProject(project.id)} aria-label="Gambar proyek">
                <Images size={16} /> <span>Gambar proyek</span>
              </button>
              {project.demo && (
                <a className="btn btn--ghost" href={project.demo} target="_blank" rel="noopener noreferrer">
                  Live Demo <ExternalLink size={15} />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
