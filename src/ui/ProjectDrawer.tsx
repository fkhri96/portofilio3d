import { ExternalLink, Github, Images, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PROFILE, smallShot, type Project, type ProjectCategory, type ProjectShot } from '../data/profile'

interface ProjectDrawerProps {
  open: boolean
  initialProjectId?: string
  onClose: () => void
}

const FILTERS: { id: 'all' | ProjectCategory; label: string }[] = [
  { id: 'all', label: `Semua (${PROFILE.projects.length})` },
  { id: 'web', label: 'Web App' },
  { id: 'si', label: 'Sistem Informasi' },
  { id: 'ai', label: 'AI & CV' },
  { id: 'game', label: 'Game Roblox' },
]

const numberOf = (project: Project) => String(PROFILE.projects.indexOf(project) + 1).padStart(2, '0')

/** The project's own screenshot, or its name set large when there is no picture of it */
function ProjectMedia({ project, shot, small = false }: { project: Project; shot?: ProjectShot; small?: boolean }) {
  const [failed, setFailed] = useState(false)
  const picture = shot?.src ?? project.image
  const src = picture && small ? smallShot(picture) : picture

  useEffect(() => {
    setFailed(false)
  }, [src])

  if (failed || !src) {
    return (
      <div className="media-cover">
        <strong>{project.title}</strong>
        <span>{project.tech.join(' · ')}</span>
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={shot?.caption ?? `Tampilan ${project.title}`}
      className="drawer-shot"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  )
}

export function ProjectDrawer({ open, initialProjectId, onClose }: ProjectDrawerProps) {
  const [filter, setFilter] = useState<'all' | ProjectCategory>('all')
  const [selected, setSelected] = useState<Project | null>(null)
  const [shotIndex, setShotIndex] = useState(0)

  useEffect(() => {
    if (!open) return
    if (initialProjectId) {
      const found = PROFILE.projects.find((p) => p.id === initialProjectId) ?? null
      setSelected(found)
      setShotIndex(0)
    } else {
      setSelected(null)
    }
  }, [open, initialProjectId])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selected) setSelected(null)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, selected, onClose])

  if (!open) return null

  const filtered =
    filter === 'all' ? PROFILE.projects : PROFILE.projects.filter((p) => p.category === filter)

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Semua proyek Ael">
      {/* Lenis swallows the wheel while the page is paused; the list has to scroll on its own */}
      <div className="drawer" data-lenis-prevent onClick={(e) => e.stopPropagation()}>
        <div className="drawer__head">
          <div>
            <p className="eyebrow-inline">Arsip Lengkap · {PROFILE.identity.handle}</p>
            <h2>
              Semua <em>Proyek</em> ({PROFILE.projects.length})
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup daftar proyek">
            <X size={20} />
          </button>
        </div>

        {selected ? (
          <div className="drawer__detail">
            <button
              type="button"
              className="back-link"
              onClick={() => {
                setSelected(null)
                setShotIndex(0)
              }}
            >
              ← Kembali ke daftar semua proyek
            </button>

            <div className="detail-grid">
              <div className="detail-media">
                <div className="detail-frame">
                  <ProjectMedia project={selected} shot={selected.shots?.[shotIndex]} />
                </div>
                {selected.shots && selected.shots.length > 0 && (
                  <>
                    <p className="detail-cap">{selected.shots[shotIndex]?.caption}</p>
                    <div className="shot-thumbs">
                      {selected.shots.map((sh, idx) => (
                        <button
                          key={sh.src}
                          type="button"
                          className={`shot-thumb ${idx === shotIndex ? 'is-on' : ''}`}
                          onClick={() => setShotIndex(idx)}
                          aria-label={sh.caption}
                          aria-pressed={idx === shotIndex}
                        >
                          <img src={smallShot(sh.src)} alt="" loading="lazy" />
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="detail-body">
                <div className="card__meta">
                  <span className="eyebrow-inline">
                    {numberOf(selected)} · {selected.kind}
                  </span>
                  <span className="badge">{selected.badge}</span>
                </div>
                <h3>{selected.title}</h3>
                <p className="body-text">{selected.summary}</p>

                <div className="detail-block">
                  <span className="kicker">Masalah</span>
                  <p className="body-sm">{selected.problem}</p>
                </div>
                <div className="detail-block">
                  <span className="kicker">Solusi</span>
                  <p className="body-sm">{selected.solution}</p>
                </div>
                <div className="detail-block">
                  <span className="kicker">Hasil</span>
                  <p className="body-sm">{selected.result}</p>
                </div>
                <div className="detail-block">
                  <span className="kicker">Teknologi</span>
                  <div className="chips">
                    {selected.tech.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </div>
                </div>

                <div className="btn-row">
                  {selected.demo && (
                    <a
                      href={selected.demo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn--primary"
                    >
                      Live Demo <ExternalLink size={15} />
                    </a>
                  )}
                  {selected.repo && (
                    <a href={selected.repo} target="_blank" rel="noopener noreferrer" className="btn btn--ghost">
                      <Github size={15} /> Source Code
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="drawer__filters" role="tablist" aria-label="Saring kategori proyek">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.id}
                  className={`filter-chip ${filter === f.id ? 'is-on' : ''}`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="drawer__grid">
              {filtered.map((project) => (
                <article
                  key={project.id}
                  className="p-card"
                  onClick={() => {
                    setSelected(project)
                    setShotIndex(0)
                  }}
                >
                  <div className="p-card__media">
                    <ProjectMedia project={project} small />
                    {project.shots && (
                      <span className="p-card__shots">
                        <Images size={12} /> {project.shots.length} gambar
                      </span>
                    )}
                  </div>
                  <div className="p-card__body">
                    <div className="card__meta">
                      <span className="mono-dim">{numberOf(project)} · {project.kind}</span>
                      <span className="badge">{project.badge}</span>
                    </div>
                    <h3>{project.title}</h3>
                    <p>{project.summary}</p>
                    <div className="chips">
                      {project.tech.slice(0, 4).map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
