import { LOGO } from './logoPaths'

interface LogoProps {
  className?: string
  /** adds the "Ael" name beside the mark */
  wordmark?: boolean
}

export function Logo({ className, wordmark = false }: LogoProps) {
  return (
    <span className={`logo ${className ?? ''}`} aria-hidden="true">
      <svg className="logo__mark" viewBox={LOGO.viewBox}>
        <circle
          cx="32"
          cy="32"
          r={LOGO.ringRadius}
          fill={LOGO.disc}
          stroke={LOGO.ring}
          strokeWidth={LOGO.ringWidth}
          transform="rotate(-90 32 32)"
        />
        <path d={LOGO.glyph} fill="#ffffff" />
      </svg>
      {wordmark && <span className="logo__word">Ael</span>}
    </span>
  )
}
