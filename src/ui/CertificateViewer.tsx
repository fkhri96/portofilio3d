import { ChevronLeft, ChevronRight, ExternalLink, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { certificateImage, certificateThumb, PROFILE, type CertificateItem, type CertificateSheet } from '../data/profile'

interface CertificateViewerProps {
  certificate: CertificateItem | null
  onSelect: (id: string) => void
  onClose: () => void
}

function SheetPicture({ sheet, title }: { sheet: CertificateSheet; title: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  return (
    <>
      {state === 'loading' && (
        <p className="cert-view__note" role="status">
          Memuat gambar sertifikat
        </p>
      )}
      {state === 'failed' ? (
        <p className="cert-view__note" role="alert">
          Gambarnya gagal dimuat. {sheet.verify ? `Sertifikat ini tetap bisa dicek di ${sheet.verify.at}.` : 'Coba muat ulang halaman.'}
        </p>
      ) : (
        <img
          src={certificateImage(sheet)}
          width={sheet.width}
          height={sheet.height}
          alt={`${sheet.label} ${title}`}
          className={state === 'ready' ? 'is-ready' : ''}
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
        />
      )}
    </>
  )
}

/** The certificate itself, large enough to read, with the issuer's own page to check it */
export function CertificateViewer({ certificate, onSelect, onClose }: CertificateViewerProps) {
  const dialog = useRef<HTMLDialogElement | null>(null)
  const id = certificate?.id
  // Kept with its certificate, so the next one opens on its first sheet again
  const [picked, setPicked] = useState<{ id?: string; sheet: number }>({ sheet: 0 })
  const sheetIndex = picked.id === id ? picked.sheet : 0

  // A modal <dialog> keeps the focus inside, closes with Escape and hands the focus back to the row that opened it
  useEffect(() => {
    const el = dialog.current
    if (!el) return
    if (id && !el.open) el.showModal()
    if (!id && el.open) el.close()
    el.scrollTop = 0
  }, [id])

  const all = PROFILE.certificates
  const at = all.findIndex((c) => c.id === id)
  const step = (by: number) => onSelect(all[(at + by + all.length) % all.length].id)
  const sheet = certificate?.sheets[sheetIndex]

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') step(1)
    else if (e.key === 'ArrowLeft') step(-1)
  }

  return (
    <dialog
      ref={dialog}
      className="cert-view"
      aria-labelledby="cert-view-title"
      data-lenis-prevent
      onClose={onClose}
      onKeyDown={onKeyDown}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {certificate && sheet && (
        <div className="cert-view__grid">
          <div className="cert-view__bar">
            <span>
              {at + 1} dari {all.length}
            </span>
            <button type="button" className="cert-view__close" onClick={onClose} aria-label="Tutup sertifikat">
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className="cert-view__sheet">
            <SheetPicture key={sheet.file} sheet={sheet} title={certificate.title} />
          </div>

          <div className="cert-view__info">
            <h2 id="cert-view-title">{certificate.title}</h2>
            <p className="cert-view__issuer">{certificate.issuer}</p>
            <p className="cert-view__text">{certificate.description}</p>

            <dl className="cert-view__facts">
              <div>
                <dt>Terbit</dt>
                <dd>{certificate.issued}</dd>
              </div>
              {certificate.validUntil && (
                <div>
                  <dt>Berlaku sampai</dt>
                  <dd>{certificate.validUntil}</dd>
                </div>
              )}
            </dl>

            {certificate.sheets.length > 1 && (
              <div className="cert-view__sheets" role="group" aria-label="Lembar sertifikat">
                {certificate.sheets.map((s, i) => (
                  <button key={s.file} type="button" aria-pressed={i === sheetIndex} onClick={() => setPicked({ id, sheet: i })}>
                    <img src={certificateThumb(s)} width={s.width} height={s.height} alt="" />
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <div className="cert-view__actions">
              {sheet.verify && (
                <a className="btn btn--primary" href={sheet.verify.url} target="_blank" rel="noopener noreferrer">
                  Cek keasliannya di {sheet.verify.at} <ExternalLink size={15} aria-hidden="true" />
                </a>
              )}
              <div className="cert-view__steps">
                <button type="button" className="btn btn--ghost" onClick={() => step(-1)}>
                  <ChevronLeft size={16} aria-hidden="true" /> Sebelumnya
                </button>
                <button type="button" className="btn btn--ghost" onClick={() => step(1)}>
                  Berikutnya <ChevronRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </dialog>
  )
}
