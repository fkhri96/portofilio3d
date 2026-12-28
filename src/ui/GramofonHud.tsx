import { Disc3, ExternalLink, Pause, Play, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PROFILE } from '../data/profile'
import { musicBus, useMusic } from '../film/journey'

interface SpotifyController {
  togglePlay: () => void
  play: () => void
  addListener: (event: string, cb: (e: { data?: { isPaused?: boolean } }) => void) => void
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: {
      createController: (
        el: HTMLElement,
        opts: { uri: string; width: string; height: number },
        cb: (ctrl: SpotifyController) => void,
      ) => void
    }) => void
  }
}

export function GramofonHud() {
  const panelOpen = useMusic((m) => m.panelOpen)
  const playing = useMusic((m) => m.playing)
  const embedRef = useRef<HTMLDivElement | null>(null)
  const ctrlRef = useRef<SpotifyController | null>(null)
  const [loadedApi, setLoadedApi] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!panelOpen || loadedApi) return
    setLoadedApi(true)

    window.onSpotifyIframeApiReady = (api) => {
      if (!embedRef.current) return
      api.createController(
        embedRef.current,
        { uri: PROFILE.spotify.uri, width: '100%', height: 152 },
        (controller) => {
          ctrlRef.current = controller
          controller.addListener('ready', () => setReady(true))
          controller.addListener('playback_update', (ev) => {
            if (ev?.data && typeof ev.data.isPaused === 'boolean') {
              musicBus.set({ playing: !ev.data.isPaused })
            }
          })
        },
      )
    }

    const script = document.createElement('script')
    script.src = 'https://open.spotify.com/embed/iframe-api/v1'
    script.async = true
    document.head.appendChild(script)
  }, [panelOpen, loadedApi])

  const togglePlay = () => {
    if (ctrlRef.current) {
      ctrlRef.current.togglePlay()
    } else {
      // Allow toggling the 3D Gramofon animation even before Spotify SDK finishes
      musicBus.set({ playing: !playing })
    }
  }

  return (
    <aside className={`gramo-hud ${panelOpen ? 'is-open' : ''}`} aria-label="Pemutar Gramofon Spotify">
      {panelOpen && (
        <div className="gramo-hud__panel">
          <div className="gramo-hud__top">
            <div className="gramo-hud__title">
              <span className={`eq-bars ${playing ? 'is-on' : ''}`} aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <div>
                <strong>{PROFILE.spotify.title}</strong>
                <small>{playing ? 'Gramofon 3D berputar' : ready ? 'Siap diputar' : 'Memuat Spotify…'}</small>
              </div>
            </div>
            <div className="gramo-hud__ctl">
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={togglePlay}
                aria-label={playing ? 'Jeda musik' : 'Putar musik'}
              >
                {playing ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button
                type="button"
                className="icon-btn icon-btn--sm"
                onClick={() => musicBus.set({ panelOpen: false })}
                aria-label="Tutup panel Spotify"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div className="gramo-hud__embed">
            <div ref={embedRef} />
          </div>

          <p className="gramo-hud__note">
            Musik tetap jalan saat kamu scroll menyusuri Boyolali.{' '}
            <a href={PROFILE.spotify.url} target="_blank" rel="noopener noreferrer">
              Buka di Spotify <ExternalLink size={11} />
            </a>
          </p>
        </div>
      )}

      {!panelOpen && playing && (
        <button
          type="button"
          className="gramo-hud__fab"
          onClick={() => musicBus.set({ panelOpen: true })}
        >
          <Disc3 className="spin" size={16} />
          <span>Gramofon aktif</span>
        </button>
      )}
    </aside>
  )
}
