import Lenis from 'lenis'
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { PROFILE, type CertificateItem } from './data/profile'
import { Director } from './engine/Director'
import { handset } from './engine/handset'
import { trackLoading } from './engine/loading'
import { tour, useTour } from './engine/tour'
import { TOTAL_VH, journey, musicBus, progressOf, type SegmentId } from './film/journey'
import { buildProgress, stageAt } from './film/buildStages'
import type { Spot } from './film/spots'
import { BuildLabels } from './ui/BuildLabels'
import { Captions } from './ui/Captions'
import { CertificateViewer } from './ui/CertificateViewer'
import { GramofonHud } from './ui/GramofonHud'
import { Loader } from './ui/Loader'
import { Nav } from './ui/Nav'
import { ProjectDrawer } from './ui/ProjectDrawer'
import { Spots } from './ui/Spots'
import { TourPanel } from './ui/TourPanel'
import { OPENING_MS, playOpening } from './ui/opening'
import { useLookAround } from './ui/useLookAround'

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="webgl-fallback">
          <h2>Terjadi gangguan tampilan</h2>
          <p>Silakan muat ulang halaman untuk membuka kembali portofolio 3D ini.</p>
          <button type="button" className="btn btn--primary" onClick={() => window.location.reload()}>
            Muat Ulang
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const lenisRef = useRef<Lenis | null>(null)
  const directorRef = useRef<Director | null>(null)
  const [ready, setReady] = useState(false)
  const [stage, setStage] = useState<'loading' | 'intro' | 'open'>('loading')
  const [webglError, setWebglError] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerProjectId, setDrawerProjectId] = useState<string | undefined>(undefined)
  const [certificate, setCertificate] = useState<CertificateItem | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2600)
  }, [])

  // Initialize Three.js Director + Lenis Smooth Scroll
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let alive = true
    let director: Director | undefined
    let cap = 0
    // While developing, React mounts everything twice. The engine waits for the mount that stays,
    // because two engines on one canvas mix up each other's pictures.
    const start = window.setTimeout(() => {
      trackLoading()
      try {
        director = new Director(canvas, () => journey.get().progress)
        directorRef.current = director
        director.start()
        const open = () => alive && setReady(true)
        void director.whenReady.then(open)
        // Never keep a visitor on a slow connection waiting behind the loader
        cap = window.setTimeout(open, 25000)
      } catch (err) {
        console.error('WebGL initialization failed:', err)
        setWebglError(true)
        setReady(true)
      }
    })
    return () => {
      alive = false
      window.clearTimeout(start)
      window.clearTimeout(cap)
      director?.dispose()
      directorRef.current = null
    }
  }, [])

  /** The name is complete: it flies to its place in the dark room while the blind opens and the lamps come on */
  const handleLoaderFull = useCallback(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (calm || journey.get().progress > 0.004) {
      setStage('open')
      return
    }
    directorRef.current?.startIntro()
    playOpening()
    setStage('intro')
    window.setTimeout(() => setStage('open'), OPENING_MS)
  }, [])

  useEffect(() => {
    const lenis = new Lenis({
      duration: 1.25,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.5,
    })
    lenisRef.current = lenis

    const syncScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
      journey.setProgress(window.scrollY / maxScroll)
    }

    lenis.on('scroll', syncScroll)
    window.addEventListener('resize', syncScroll)
    syncScroll()

    let rafId = 0
    const raf = (time: number) => {
      lenis.raf(time)
      rafId = requestAnimationFrame(raf)
    }
    rafId = requestAnimationFrame(raf)

    return () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('resize', syncScroll)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  const touring = useTour() !== null

  // The journey waits behind the loader, the project drawer, a certificate, and a building that is being explained
  useEffect(() => {
    const behind = drawerOpen || certificate !== null || stage === 'loading'
    if (behind || touring) lenisRef.current?.stop()
    else lenisRef.current?.start()
    // On a tour only for fingers: elsewhere the page would jump sideways as its scroll bar goes
    document.body.style.overflow = behind || (touring && window.matchMedia('(pointer: coarse)').matches) ? 'hidden' : ''
    document.documentElement.classList.toggle('is-touring', touring)
  }, [drawerOpen, certificate, stage, touring])

  /** Goes along the page to a share of it; longer ways start and end gently, so that what lies between can be seen */
  const travel = useCallback((progress: number, seconds: number) => {
    if (tour.current) {
      tour.close()
      lenisRef.current?.start()
    }
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight)
    const y = progress * maxScroll
    if (!lenisRef.current) return window.scrollTo({ top: y, behavior: 'smooth' })
    const gentle = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2)
    lenisRef.current.scrollTo(y, seconds > 2 ? { duration: seconds, easing: gentle } : { duration: seconds })
  }, [])

  const jumpToSegment = useCallback((id: SegmentId) => {
    const localTarget =
      id === 'hero'
        ? 0
        : id === 'worldWeb' || id === 'worldAi'
          ? 0.65
          : id === 'routeMap'
            ? 0.48
            : id === 'kelok9'
              ? 0.35
              : id === 'worldRoblox' || id === 'allProjects'
                ? 0.357
                : id === 'bridge'
                  ? 0.12
                  : id === 'boyolali'
                    ? 0.21
                    : id === 'roomAbout'
                      ? 0.67
                      : 0.92
    travel(progressOf(id, localTarget), 1.55)
  }, [travel])

  const openProjects = useCallback((projectId?: string) => {
    setDrawerProjectId(projectId)
    setDrawerOpen(true)
  }, [])

  const openCertificate = useCallback((id: string) => {
    setCertificate(PROFILE.certificates.find((c) => c.id === id) ?? null)
  }, [])
  const closeCertificate = useCallback(() => setCertificate(null), [])

  /** What happens when something in one of the places is clicked */
  const handleSpot = useCallback(
    ({ does }: Spot) => {
      if ('tour' in does) {
        // A building that is still going up is explained from the stage it has come to, a finished one from the start
        const { local } = journey.get()
        const progress = does.tour === 'worldRoblox' ? 1 : buildProgress(does.tour, local)
        tour.open(does.tour, progress < 1 ? stageAt(progress) : 0)
      }
      else if ('project' in does) {
        // It is in front when the visitor comes back from its details
        handset.show(PROFILE.projects.findIndex((p) => p.id === does.project))
        openProjects(does.project)
      }
      else if ('certificate' in does) openCertificate(does.certificate)
      else if ('link' in does) window.open(does.link, '_blank', 'noopener,noreferrer')
      else if ('go' in does) travel(progressOf(does.go, does.local), does.seconds)
      else if (does.toggle === 'lamp') directorRef.current?.toggleLamp()
      else musicBus.set({ panelOpen: !musicBus.get().panelOpen })
    },
    [openCertificate, openProjects, travel],
  )
  const explorable = stage === 'open' && !drawerOpen && !certificate && !webglError
  useLookAround(directorRef, explorable, touring, handleSpot)

  return (
    <AppErrorBoundary>
      <div className="app" data-stage={stage}>
      <Loader ready={ready} done={stage !== 'loading'} onFull={handleLoaderFull} />

      {webglError ? (
        <div className="webgl-fallback">
          <h2>Mode 3D tidak tersedia di browser ini</h2>
          <p>Kamu tetap bisa menjelajahi seluruh {PROFILE.projects.length} proyek Ael lewat arsip interaktif.</p>
          <button type="button" className="btn btn--primary" onClick={() => openProjects()}>
            Buka Semua Proyek ({PROFILE.projects.length})
          </button>
        </div>
      ) : (
        <canvas ref={canvasRef} className="stage-canvas" aria-label="Dunia 3D Kepulauan Diorama Ael" />
      )}

      <BuildLabels />
      <Nav onJump={jumpToSegment} />

      <main className="ui-overlay">
        <Captions
          onJump={jumpToSegment}
          onOpenProjects={openProjects}
          onOpenCertificate={openCertificate}
          onToast={showToast}
        />
      </main>

      <Spots enabled={explorable && !touring} onUse={handleSpot} />
      <TourPanel onOpenProject={openProjects} />

      <GramofonHud />

      <ProjectDrawer
        open={drawerOpen}
        initialProjectId={drawerProjectId}
        onClose={() => setDrawerOpen(false)}
      />

      <CertificateViewer certificate={certificate} onSelect={openCertificate} onClose={closeCertificate} />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Scroll runway driving the entire 3D camera journey */}
      <div className="scroll-runway" style={{ height: `${TOTAL_VH}vh` }} aria-hidden="true" />
      </div>
    </AppErrorBoundary>
  )
}
