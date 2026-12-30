import { Disc3, ExternalLink, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { PROFILE } from '../data/profile'
import { musicBus, useJourney, useMusic, type SegmentId } from '../film/journey'
import { Logo } from './Logo'

interface NavProps {
  onJump: (id: SegmentId) => void
}

const SIMPLE_LINKS: { id: SegmentId; label: string; activeSegments: SegmentId[] }[] = [
  { id: 'worldWeb', label: 'Projects', activeSegments: ['worldWeb', 'worldAi', 'routeMap', 'kelok9', 'worldRoblox', 'allProjects'] },
  { id: 'bridge', label: 'Skills', activeSegments: ['bridge'] },
  { id: 'boyolali', label: 'About', activeSegments: ['boyolali', 'roomAbout'] },
  { id: 'contact', label: 'Contact', activeSegments: ['contact'] },
]

export function Nav({ onJump }: NavProps) {
  const segment = useJourney((s) => s.segment)
  const progress = useJourney((s) => s.progress)
  const playing = useMusic((m) => m.playing)
  const panelOpen = useMusic((m) => m.panelOpen)
  const [mobileMenu, setMobileMenu] = useState(false)

  const handleJump = (id: SegmentId) => {
    setMobileMenu(false)
    onJump(id)
  }

  return (
    <header className="nav nav--minimal">
      <div className="nav__bar nav__bar--minimal">
        <button
          type="button"
          className="nav__logo"
          onClick={() => handleJump('hero')}
          aria-label="Alhady Fakhri Algayansyah — Home"
        >
          <Logo wordmark />
        </button>

        <div className="nav__right">
          <nav className="nav__links" aria-label="Main navigation">
            {SIMPLE_LINKS.map((item) => {
              const isActive = item.activeSegments.includes(segment)
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav__link ${isActive ? 'is-active' : ''}`}
                  onClick={() => handleJump(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.label}
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            className={`nav__music-icon ${playing || panelOpen ? 'is-accent' : ''}`}
            onClick={() => musicBus.set({ panelOpen: !panelOpen })}
            aria-label="Toggle Spotify Gramophone"
            title="Spotify Playlist"
          >
            <Disc3 className={`ico ${playing ? 'spin' : ''}`} size={17} />
          </button>

          <a
            className="nav__outline-btn"
            href={PROFILE.contacts.website}
            target="_blank"
            rel="noopener noreferrer"
            title="Portofolio biasa, tanpa perjalanan 3D"
          >
            Classic Mode
            <ExternalLink size={14} aria-hidden="true" />
          </a>

          <button
            type="button"
            className="nav__burger"
            onClick={() => setMobileMenu((v) => !v)}
            aria-label="Toggle navigation menu"
          >
            {mobileMenu ? <X size={19} /> : <Menu size={19} />}
          </button>
        </div>
      </div>

      <div className="nav__progress nav__progress--minimal" aria-hidden="true">
        <span style={{ transform: `scaleX(${progress.toFixed(4)})` }} />
      </div>

      {mobileMenu && (
        <div className="nav__mobile">
          {SIMPLE_LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav__mobile-item ${item.activeSegments.includes(segment) ? 'is-active' : ''}`}
              onClick={() => handleJump(item.id)}
            >
              {item.label}
            </button>
          ))}
          <a
            className="nav__mobile-item nav__mobile-item--wide"
            href={PROFILE.contacts.website}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMobileMenu(false)}
          >
            Classic Mode
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      )}
    </header>
  )
}
