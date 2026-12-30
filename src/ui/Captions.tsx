import { BUILD_WINDOW, buildProgress, STAGES, stageAt, stageShare } from '../film/buildStages'
import { gateAhead, wayToGate } from '../scenes/caveLayout'
import {
  Check,
  Copy,
  ExternalLink,
  Github,
  MessageCircle,
} from 'lucide-react'
import { Fragment, useState, type ReactNode } from 'react'
import {
  certificateThumb,
  PROFILE,
  projectAt,
  projectsWith,
  PROJECT_PLACES,
  whatsappUrl,
  type ProjectPlace,
} from '../data/profile'
import { handset, useHandset } from '../engine/handset'
import { HANDSET, handsetVh } from '../film/handset'
import { useJourney, type SegmentId } from '../film/journey'
import { mapClock } from '../film/sun'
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
  // The waterfall has nothing to build; its caption makes way before the camera comes down to the phone
  const site = place === 'worldRoblox' ? null : place
  const inWorld = local >= (site ? 0.03 : 0.043) && local <= (site ? 0.94 : 0.97)
  const isInfo = local >= (site ? BUILD_WINDOW[site][1] + 0.05 : 0.57)
  const progress = site ? buildProgress(site, Math.max(0, local)) : 0
  const stage = stageAt(progress)
  const layer = project.layers?.[stage]

  return (
    <>
      <div className={`world-shade ${inWorld ? 'is-on' : ''}`} aria-hidden="true" />
      <section className={`cap cap--left cap--clear ${inWorld ? 'is-on' : ''}`} aria-hidden={!inWorld}>
        <p className="clear-eyebrow">
          <span className="roomy">
            Proyek {PROJECT_PLACES.indexOf(place) + 1} dari {PROJECT_PLACES.length} ·{' '}
          </span>
          {PLACE_NAMES[place]} · {PLACE_HOURS[place].clock} WIB
        </p>
        <h2 className={isInfo ? 'clear-title clear-title--sm' : 'clear-title'}>{project.title}</h2>

        {!isInfo ? (
          <>
            <p className="clear-kind">{project.kind}</p>
            <p className="clear-text">{project.summary}</p>
            {site && <StageBars progress={progress} />}
            {site && layer && (
              <div className="stage-now" key={stage}>
                <strong>{STAGE_NAMES[stage]}</strong>
                <p>{layer.name}</p>
                <p className="roomy">{layer.text}</p>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Where the copy keeps to the foot of the picture, the story is left to the drawer */}
            <p className="clear-kind clear-kind--short">{project.kind}</p>
            <div className="clear-story">
              <h3>Masalah</h3>
              <p>{project.problem}</p>
              <h3>Solusi</h3>
              <p>{project.solution}</p>
              <h3>Hasil</h3>
              <p>{project.result}</p>
              <h3>Teknologi</h3>
              <p>{project.tech.join(' · ')}</p>
            </div>
            <div className="btn-row">
              {project.demo && (
                <a href={project.demo} target="_blank" rel="noopener noreferrer" className="btn btn--primary">
                  Live Demo <ExternalLink size={15} />
                </a>
              )}
              {project.repo && (
                <a href={project.repo} target="_blank" rel="noopener noreferrer" className={`btn btn--ghost ${project.demo ? 'roomy' : ''}`}>
                  <Github size={15} /> Source Code
                </a>
              )}
              <button type="button" className="btn btn--ghost" onClick={() => onOpenProjects(project.id)}>
                Detail &amp; Galeri
              </button>
            </div>
          </>
        )}
      </section>
    </>
  )
}

/** Copy at the foot of the picture, where the middle belongs to what stands or hangs in it */
function FootCaption({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <>
      <div className={`foot-shade ${on ? 'is-on' : ''}`} aria-hidden="true" />
      <section className={`foot ${on ? 'is-on' : ''}`} aria-hidden={!on}>
        {children}
      </section>
    </>
  )
}

/** Beside the row of phones at the pool: what the one in front is about, and the way to all the others */
function AllProjectsCaption({ onOpenProjects }: Pick<CaptionsProps, 'onOpenProjects'>) {
  const shown = useHandset()
  const s = useJourney((j) => (j.segment === 'allProjects' ? handsetVh(j.progress) : -1))
  const project = PROFILE.projects[shown]
  const words = project.title.split(' ')
  return (
    <FootCaption on={s > HANDSET.near[1] - 12 && s < HANDSET.away[0] + 4}>
      <div className="foot__words foot__words--phone" key={project.id} aria-live="polite">
        <p className="clear-eyebrow">{project.kind}</p>
        <h2 className="foot__title">
          {words.slice(0, -1).join(' ')} <span className="text-blue">{words.at(-1)}</span>
        </h2>
        <p className="roomy">{project.summary}</p>
        <div className="btn-row">
          {project.demo && (
            <a href={project.demo} target="_blank" rel="noopener noreferrer" className="btn btn--primary">
              Live Demo <ExternalLink size={15} />
            </a>
          )}
          <button type="button" className={`btn ${project.demo ? 'btn--ghost' : 'btn--primary'}`} onClick={() => onOpenProjects(project.id)}>
            Detail &amp; Galeri
          </button>
        </div>
      </div>
      <div className="foot__row" role="group" aria-label="Semua proyek">
        {PROFILE.projects.map((p, i) => (
          <button key={p.id} type="button" aria-label={p.title} aria-current={i === shown ? 'true' : undefined} onClick={() => handset.show(i)} />
        ))}
      </div>
    </FootCaption>
  )
}

function BridgeCaption({ onOpenProjects }: Pick<CaptionsProps, 'onOpenProjects'>) {
  const local = useJourney((s) => (s.segment === 'bridge' ? s.local : -1))
  const opening = local <= 0.125
  const gates = PROFILE.skillGates
  const gate = gates[gateAhead(Math.max(0, local), gates.length)]

  return (
    <FootCaption on={local > 0.02 && local <= 0.94}>
      {opening ? (
        <div className="foot__words" key="opening">
          <h2 className="foot__title">
            Skill &amp; <span className="text-blue">Tech Stack</span>
          </h2>
          <p>
            Paling sering saya pakai: Laravel, React, Next.js, TypeScript, MySQL, Tailwind CSS, Gemini AI, dan Roblox Studio (Luau).
          </p>
        </div>
      ) : (
        /* The slab itself names the tools; this tells what they are for and where I have used them */
        <div className="foot__words" key={gate.id}>
          <p className="clear-eyebrow">{gate.title}</p>
          <h2>{gate.subtitle}</h2>
          <p>
            Dipakai di{' '}
            {projectsWith(gate).map((p, i, all) => (
              <Fragment key={p.id}>
                {i > 0 && (i === all.length - 1 ? ' dan ' : ', ')}
                <button type="button" onClick={() => onOpenProjects(p.id)}>
                  {p.title}
                </button>
              </Fragment>
            ))}
          </p>
        </div>
      )}
      <div className="stage-bars" aria-hidden="true">
        {gates.map((g, i) => (
          <span key={g.id}>
            <i style={{ transform: `scaleX(${wayToGate(Math.max(0, local), i)})` }} />
          </span>
        ))}
      </div>
    </FootCaption>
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
            <div className="stage-now" key={stage}>
              <strong>{now.title}</strong>
              <p>{now.detail}</p>
            </div>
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
    <FootCaption on={active}>
      <div className="foot__words" key={stage}>
        {stage === 'cert' ? (
          <>
            <p className="clear-eyebrow">Sertifikat dari {FRAMED.issuer}</p>
            <h2>{FRAMED.title}</h2>
            <button type="button" className="btn btn--ghost" aria-haspopup="dialog" onClick={() => onOpenCertificate(FRAMED.id)}>
              Lihat {PROFILE.certificates.length} sertifikat
            </button>
          </>
        ) : (
          <>
            <p className="clear-eyebrow">Dinding galeri</p>
            <h2>Tempat-tempat di perjalanan ini</h2>
            <p>Klik fotonya untuk pergi ke tempat itu.</p>
          </>
        )}
      </div>
    </FootCaption>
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
          <div className="contact-whatsapp">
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
          <button type="button" className="btn btn--ghost roomy" onClick={copyEmail}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Tersalin' : 'Salin email'}
          </button>
        </div>

        <p className="contact-domisili roomy">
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
      <AllProjectsCaption onOpenProjects={onOpenProjects} />
      <BridgeCaption onOpenProjects={onOpenProjects} />
      <BoyolaliCaption onOpenCertificate={onOpenCertificate} />
      <RoomAboutCaption onOpenCertificate={onOpenCertificate} />
      <ContactCaption onToast={onToast} />
    </div>
  )
}
