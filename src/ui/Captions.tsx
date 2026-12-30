import { BUILD_WINDOW, buildProgress, STAGES, stageAt, stageShare } from '../film/buildStages'
import { gateAhead } from '../scenes/caveLayout'
import {
  Check,
  Copy,
  ExternalLink,
  Github,
  MessageCircle,
  Rotate3d,
} from 'lucide-react'
import { useState } from 'react'
import {
  certificateThumb,
  PROFILE,
  projectAt,
  PROJECT_PLACES,
  whatsappUrl,
  type ProjectPlace,
} from '../data/profile'
import { tour } from '../engine/tour'
import { useJourney, type SegmentId } from '../film/journey'
import { mapClock } from '../film/sun'
import type { TourPlace } from '../film/tours'
import type { Hour } from '../world/Hour'
import { HOURS } from '../world/hours'

interface CaptionsProps {
  onJump: (id: SegmentId) => void
  onOpenProjects: (projectId?: string) => void
  onOpenCertificate: (certificateId: string) => void
  onToast: (msg: string) => void
}

function HeroCaption({ onJump }: Pick<CaptionsProps, 'onJump'>) {
  const active = useJourney((s) => s.segment === 'hero' && s.local < 0.88)
  return (
    <>
    <div className={`room-shade ${active ? 'is-on' : ''}`} aria-hidden="true" />
    <section className={`cap cap--left cap--hero ${active ? 'is-on' : ''}`} aria-hidden={!active}>
      <div className="hero-editorial">
        <p className="hero-greeting">Halo, saya</p>
        <h1 className="hero-giant">
          <span className="hero-word">Alhady</span> <span className="hero-word">Fakhri</span>
          <br />
          <span className="hero-word text-blue">Algayansyah</span>
        </h1>
        <p className="hero-role">{PROFILE.identity.role}</p>
        <p className="hero-stack">Laravel · React · Next.js · Midtrans · Luau</p>
        <p className="hero-summary">
          Saya membangun aplikasi web utuh dari database sampai tampilan, serta dunia game di Roblox Studio — dari{' '}
          <strong>Boyolali, Jawa Tengah</strong>.
        </p>

        <div className="btn-row">
          <button type="button" className="btn btn--primary" onClick={() => onJump('worldWeb')}>
            Lihat proyek
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onJump('contact')}>
            Hubungi saya
          </button>
        </div>
      </div>

      <p className="scroll-cue">
        <span className="scroll-cue__line" />
        Gulir untuk masuk
      </p>
    </section>
    </>
  )
}

/** Five thin bars, one per building stage */
function StageBars({ progress }: { progress: number }) {
  return (
    <div className="stage-bars" role="progressbar" aria-label="Tahap pembangunan" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
      {STAGES.map((_, i) => (
        <span key={i}>
          <i style={{ transform: `scaleX(${stageShare(progress, i)})` }} />
        </span>
      ))}
    </div>
  )
}

/** What the building has come to. A click has that part explained on the building itself. */
function StageNow({ place, stage, title, lines }: { place: TourPlace; stage: number; title: string; lines: readonly string[] }) {
  return (
    <button type="button" className="stage-now stage-now--leads" onClick={() => tour.open(place, stage)}>
      <strong>
        {title}
        <em>
          <Rotate3d size={16} aria-hidden="true" /> Tur 3D
        </em>
      </strong>
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </button>
  )
}

const STAGE_NAMES = ['Desain UI', 'Database', 'Backend', 'Frontend', 'Deploy'] as const

const PLACE_NAMES: Record<ProjectPlace, string> = {
  worldWeb: 'Kompleks Kabupaten Boyolali',
  worldAi: 'Simpang Siaga, Boyolali',
  kelok9: 'Kelok 9, Lima Puluh Kota',
  worldRoblox: 'Air Terjun Baburai, Padang Pariaman',
}

const PLACE_HOURS: Record<ProjectPlace, Hour> = {
  worldWeb: HOURS.boyolali,
  worldAi: HOURS.simpang,
  kelok9: HOURS.kelok9,
  worldRoblox: HOURS.baburai,
}

function WorldCaption({
  place,
  onOpenProjects,
}: {
  place: ProjectPlace
  onOpenProjects: (projectId?: string) => void
}) {
  const project = projectAt(place)
  const local = useJourney((s) => (s.segment === place ? s.local : -1))
  // The waterfall has nothing to build; its caption makes way before the camera dives
  const site = place === 'worldRoblox' ? null : place
  const inWorld = local >= 0.03 && local <= (site ? 0.94 : 0.74)
  const isInfo = local >= (site ? BUILD_WINDOW[site][1] + 0.05 : 0.4)
  const progress = site ? buildProgress(site, Math.max(0, local)) : 0
  const stage = stageAt(progress)
  const layer = project.layers?.[stage]

  return (
    <>
      <div className={`world-shade ${inWorld ? 'is-on' : ''}`} aria-hidden="true" />
      <section className={`cap cap--left cap--clear ${inWorld ? 'is-on' : ''}`} aria-hidden={!inWorld}>
        <p className="clear-eyebrow">
          Proyek {PROJECT_PLACES.indexOf(place) + 1} dari {PROJECT_PLACES.length} · {PLACE_NAMES[place]} · {PLACE_HOURS[place].clock} WIB
        </p>
        <h2 className={isInfo ? 'clear-title clear-title--sm' : 'clear-title'}>{project.title}</h2>

        {!isInfo ? (
          <>
            <p className="clear-kind">{project.kind}</p>
            <p className="clear-text">{project.summary}</p>
            {site && <StageBars progress={progress} />}
            {site && layer && <StageNow key={stage} place={site} stage={stage} title={STAGE_NAMES[stage]} lines={[layer.name, layer.text]} />}
          </>
        ) : (
          <div className="clear-story">
            <h3>Masalah</h3>
            <p>{project.problem}</p>
            <h3>Solusi</h3>
            <p>{project.solution}</p>
            <h3>Hasil</h3>
            <p>{project.result}</p>
            <h3>Teknologi</h3>
            <p className="clear-tech">{project.tech.join(' · ')}</p>

            <div className="btn-row">
              {project.demo && (
                <a href={project.demo} target="_blank" rel="noopener noreferrer" className="btn btn--primary">
                  Live Demo <ExternalLink size={15} />
                </a>
              )}
              <button type="button" className="btn btn--ghost" onClick={() => tour.open(place, 0)}>
                <Rotate3d size={16} aria-hidden="true" /> Tur 3D
              </button>
              {project.repo && (
                <a href={project.repo} target="_blank" rel="noopener noreferrer" className="btn btn--ghost btn--repo">
                  <Github size={15} /> Source Code
                </a>
              )}
              <button type="button" className="btn btn--ghost" onClick={() => onOpenProjects(project.id)}>
                Detail &amp; Galeri
              </button>
            </div>
          </div>
        )}
      </section>
    </>
  )
}

function BridgeCaption() {
  const local = useJourney((s) => (s.segment === 'bridge' ? s.local : -1))
  const introActive = local >= 0.02 && local <= 0.12
  const hudActive = local > 0.13 && local <= 0.94
  const gates = PROFILE.skillGates
  const gateIdx = gateAhead(Math.max(0, local), gates.length)
  const gate = gates[gateIdx]

  return (
    <>
      {/* Bold frameless SKILL & TECH STACK intro matching Photos 3 & 4! */}
      <section className={`cap cap--left cap--skill-cave ${introActive ? 'is-on' : ''}`} aria-hidden={!introActive}>
        <div className="skill-cave-hero">
          <h2 className="skill-cave-giant">
            SKILL &amp;
            <br />
            TECH STACK
          </h2>
          <p className="skill-cave-sub">Most frequently used</p>
          <p className="skill-cave-list">
            Laravel, React, Next.js, TypeScript, MySQL, Tailwind CSS, Gemini AI, Roblox Studio (Luau)
          </p>
        </div>
      </section>

      {/* Names the slate slab the visitor is walking toward */}
      <section className={`cave-hud ${hudActive ? 'is-on' : ''}`} aria-hidden={!hudActive}>
        <div className="cave-hud__pill">
          <div className="cave-hud__top">
            <span className="eyebrow-inline">Gua Balik Air Terjun · Tech Stack</span>
            <span className="mono-badge" style={{ borderColor: gate.accent, color: gate.accent }}>
              {gate.number} / 0{gates.length}
            </span>
          </div>
          <div className="cave-hud__row">
            <strong className="cave-hud__title">{gate.title}</strong>
            <div className="route-log route-log--compact" aria-label="API telemetry">
              <span className={`route-log__method ${gate.routeLog.method === 'POST' ? 'is-post' : ''}`}>
                {gate.routeLog.method}
              </span>
              <span className="route-log__path">{gate.routeLog.path}</span>
              <span className="route-log__code">{gate.routeLog.code}</span>
              <span className="route-log__ms">{gate.routeLog.ms}ms</span>
            </div>
          </div>
          <div className="gate-dots" aria-hidden="true">
            {gates.map((g, i) => (
              <span
                key={g.id}
                className={i === gateIdx ? 'is-on' : ''}
                style={i === gateIdx ? { background: g.accent } : undefined}
              />
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

const ROUTE = [
  {
    from: 0,
    title: 'Boyolali, Jawa Tengah',
    text: 'Tempat saya sekolah dari SD sampai kuliah Teknik Informatika di Universitas Boyolali.',
  },
  {
    from: 0.46,
    title: 'Bekasi, Jawa Barat',
    text: 'Kota kelahiran saya, sebelum rutenya menyeberangi Selat Sunda.',
  },
  {
    from: 0.71,
    title: 'Padang, Sumatera Barat',
    text: 'Tanah asal orang tua saya. Dari sini perjalanan masuk ke Kelok 9, Air Terjun Baburai, dan Jam Gadang.',
  },
] as const

function RouteMapCaption() {
  const local = useJourney((s) => (s.segment === 'routeMap' ? s.local : -1))
  const active = local >= 0.05 && local <= 0.93
  const phase = local >= ROUTE[2].from ? 2 : local >= ROUTE[1].from ? 1 : 0

  return (
    <>
      <div className={`world-shade ${active ? 'is-on' : ''}`} aria-hidden="true" />
      <section className={`cap cap--left cap--clear ${active ? 'is-on' : ''}`} aria-hidden={!active}>
        <p className="clear-eyebrow">Perjalanan · {mapClock(Math.max(0, local))} WIB</p>
        <h2 className="clear-title clear-title--md">Dari Boyolali ke Sumatera Barat</h2>
        <div className="stage-now clear-next" key={phase}>
          <strong>{ROUTE[phase].title}</strong>
          <p>{ROUTE[phase].text}</p>
        </div>
        <p className="clear-credit">Citra satelit NASA Blue Marble, Earth at Night, dan VIIRS. Ketinggian dari Terrain Tiles.</p>
      </section>
    </>
  )
}

const SCHOOL = [...PROFILE.education].reverse()

function BoyolaliCaption({ onOpenCertificate }: Pick<CaptionsProps, 'onOpenCertificate'>) {
  const local = useJourney((s) => (s.segment === 'boyolali' ? s.local : -1))
  // Makes way before the camera leaves for the dial of the clock
  const active = local >= 0.042 && local <= 0.79
  const showCertificates = local >= BUILD_WINDOW.boyolali[1] + 0.05
  const progress = buildProgress('boyolali', Math.max(0, local))
  const stage = stageAt(progress)
  const birth = PROFILE.boyolaliNotes[0]
  const now = stage === 0 ? { title: 'Lahir di Bekasi', detail: birth.desc } : SCHOOL[Math.min(SCHOOL.length - 1, stage - 1)]

  return (
    <>
      <div className={`world-shade ${active ? 'is-on' : ''}`} aria-hidden="true" />
      <div className={`world-shade world-shade--list ${active && showCertificates ? 'is-on' : ''}`} aria-hidden="true" />
      <section
        className={`cap cap--left cap--clear ${showCertificates ? 'cap--certs' : ''} ${active ? 'is-on' : ''}`}
        aria-hidden={!active}
      >
        <p className="clear-eyebrow">Jam Gadang, Bukittinggi · {HOURS.jamGadang.clock} WIB</p>
        {!showCertificates ? (
          <>
            <h2 className="clear-title clear-title--md">Lahir di Bekasi, darah Padang, tumbuh di Boyolali</h2>
            <p className="clear-text">{PROFILE.identity.aboutParagraphs[0]}</p>
            <StageBars progress={progress} />
            <StageNow key={stage} place="boyolali" stage={stage} title={now.title} lines={[now.detail]} />
          </>
        ) : (
          <>
            <h2 className="clear-title clear-title--sm cert-title">Sertifikat Saya</h2>
            <p className="clear-text cert-hint">Klik salah satu untuk melihat sertifikat aslinya.</p>
            <ul className="cert-list">
              {PROFILE.certificates.map((c) => {
                const [front] = c.sheets
                return (
                  <li key={c.id}>
                    <button type="button" className="cert-row" aria-haspopup="dialog" onClick={() => onOpenCertificate(c.id)}>
                      <img src={certificateThumb(front)} width={front.width} height={front.height} alt="" />
                      <span>
                        <strong>{c.title}</strong>
                        <small>{c.issuer}</small>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>
    </>
  )
}

/** The certificate in the frame on the wall */
const FRAMED = PROFILE.certificates[0]

function RoomAboutCaption({ onOpenCertificate }: Pick<CaptionsProps, 'onOpenCertificate'>) {
  const local = useJourney((s) => (s.segment === 'roomAbout' ? s.local : -1))
  const active = local >= 0.457 && local <= 0.985
  // The camera leaves the framed certificate at 0.75 and reaches the photos at 0.88
  const stage = local < 0.806 ? 'cert' : 'photos'

  return (
    <section className={`cave-hud ${active ? 'is-on' : ''}`} aria-hidden={!active}>
      <div className="cave-hud__pill">
        <div className="cave-hud__top">
          <span className="eyebrow-inline">
            {stage === 'cert' ? `Sertifikat · ${FRAMED.issuer}` : 'Dinding Galeri · Bekasi · Padang · Boyolali'}
          </span>
          {stage === 'photos' && (
            <span className="mono-badge" style={{ borderColor: '#3b82f6', color: '#8db8ff' }}>
              5 Foto Kenangan
            </span>
          )}
        </div>
        <div className={`cave-hud__row ${stage === 'cert' ? 'cave-hud__row--action' : ''}`}>
          <strong className="cave-hud__title">
            {stage === 'cert'
              ? FRAMED.title
              : 'Klik fotonya untuk pergi ke tempat itu'}
          </strong>
          {stage === 'cert' && (
            <button type="button" className="btn btn--ghost" aria-haspopup="dialog" onClick={() => onOpenCertificate(FRAMED.id)}>
              Lihat {PROFILE.certificates.length} sertifikat
            </button>
          )}
        </div>
      </div>
    </section>
  )
}

function ContactCaption({ onToast }: Pick<CaptionsProps, 'onToast'>) {
  const active = useJourney((s) => s.segment === 'contact' && s.local >= 0.08)
  const [copied, setCopied] = useState(false)

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(PROFILE.contacts.email)
    } catch {
      // ignore fallback
    }
    setCopied(true)
    onToast(`Email disalin: ${PROFILE.contacts.email}`)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <>
    <div className={`room-shade ${active ? 'is-on' : ''}`} aria-hidden="true" />
    <section className={`cap cap--left cap--contact-clean ${active ? 'is-on' : ''}`} aria-hidden={!active}>
      <div className="contact-editorial">
        <h2 className="contact-giant">
          Mari{' '}
          <br />
          <span className="text-blue">terhubung</span>
        </h2>

        <dl className="contact-table">
          <div>
            <dt>Email</dt>
            <dd>
              <button type="button" className="contact-link" onClick={copyEmail}>
                {copied ? 'Tersalin ✓' : PROFILE.contacts.email}
              </button>
            </dd>
          </div>
          <div>
            <dt>WhatsApp</dt>
            <dd>
              <a
                href={whatsappUrl('Halo Ael, saya tertarik ngobrol soal proyek setelah melihat portofolio 3D kamu.')}
                target="_blank"
                rel="noopener noreferrer"
                className="contact-link"
              >
                {PROFILE.contacts.whatsappLabel}
              </a>
            </dd>
          </div>
          <div>
            <dt>Telegram</dt>
            <dd>
              <a href={PROFILE.contacts.telegramUrl} target="_blank" rel="noopener noreferrer" className="contact-link">
                @{PROFILE.contacts.telegram}
              </a>
            </dd>
          </div>
          <div>
            <dt>LinkedIn</dt>
            <dd>
              <a href={PROFILE.contacts.linkedin} target="_blank" rel="noopener noreferrer" className="contact-link">
                Alhady Fakhri Algayansyah
              </a>
            </dd>
          </div>
          <div>
            <dt>GitHub</dt>
            <dd>
              <a href={PROFILE.contacts.github} target="_blank" rel="noopener noreferrer" className="contact-link">
                github.com/fkhri96
              </a>
            </dd>
          </div>
          <div>
            <dt>Instagram</dt>
            <dd>
              <a href={PROFILE.contacts.instagram} target="_blank" rel="noopener noreferrer" className="contact-link">
                @ryalwaysv2
              </a>
            </dd>
          </div>
          <div>
            <dt>TikTok</dt>
            <dd>
              <a href={PROFILE.contacts.tiktok} target="_blank" rel="noopener noreferrer" className="contact-link">
                @ririiahhh
              </a>
            </dd>
          </div>
        </dl>

        <div className="btn-row" style={{ marginTop: 18 }}>
          <a
            href={whatsappUrl('Halo Ael, saya ingin berdiskusi soal proyek.')}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--primary"
          >
            <MessageCircle size={17} /> Chat WhatsApp
          </a>
          <button type="button" className="btn btn--ghost" onClick={copyEmail}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Tersalin' : 'Salin email'}
          </button>
        </div>

        <p className="contact-domisili">
          Domisili: {PROFILE.identity.location} · Lahir Bekasi · Asal Padang, Sumatera Barat
        </p>
      </div>
    </section>
    </>
  )
}

export function Captions({ onJump, onOpenProjects, onOpenCertificate, onToast }: CaptionsProps) {
  return (
    <div className="captions-layer">
      <HeroCaption onJump={onJump} />
      <WorldCaption place="worldWeb" onOpenProjects={onOpenProjects} />
      <WorldCaption place="worldAi" onOpenProjects={onOpenProjects} />
      <RouteMapCaption />
      <WorldCaption place="kelok9" onOpenProjects={onOpenProjects} />
      <WorldCaption place="worldRoblox" onOpenProjects={onOpenProjects} />
      <BridgeCaption />
      <BoyolaliCaption onOpenCertificate={onOpenCertificate} />
      <RoomAboutCaption onOpenCertificate={onOpenCertificate} />
      <ContactCaption onToast={onToast} />
    </div>
  )
}
