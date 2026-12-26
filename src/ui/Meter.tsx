import { num } from '../core/i18n.ts'
import type { Lang } from '../core/types.ts'

export function Meter({
  label,
  value,
  max = 100,
  lang,
  tone = 'neutral',
  inverted = false,
}: {
  label: string
  value: number
  max?: number
  lang: Lang
  tone?: 'neutral' | 'good' | 'warn' | 'bad'
  /** For hunger/thirst, a high value is the bad end of the scale. */
  inverted?: boolean
}) {
  const ratio = Math.max(0, Math.min(1, value / max))
  const severity =
    tone !== 'neutral'
      ? tone
      : inverted
        ? ratio > 0.75
          ? 'bad'
          : ratio > 0.5
            ? 'warn'
            : 'good'
        : ratio < 0.25
          ? 'bad'
          : ratio < 0.5
            ? 'warn'
            : 'good'

  return (
    <div className="meter" data-tone={severity}>
      <div className="meter__row">
        <span className="meter__label">{label}</span>
        <span className="meter__value">{num(lang, value)}</span>
      </div>
      <div
        className="meter__track"
        role="meter"
        aria-valuenow={Math.round(value)}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={label}
      >
        <i style={{ inlineSize: `${ratio * 100}%` }} />
      </div>
    </div>
  )
}

export function BipolarMeter({
  label,
  value,
  lang,
}: {
  label: string
  value: number
  lang: Lang
}) {
  const clamped = Math.max(-100, Math.min(100, value))
  const ratio = (clamped + 100) / 200
  const tone = clamped < -35 ? 'bad' : clamped < 10 ? 'warn' : 'good'
  return (
    <div className="meter meter--bipolar" data-tone={tone}>
      <div className="meter__row">
        <span className="meter__label">{label}</span>
        <span className="meter__value">
          {clamped > 0 ? '+' : ''}
          {num(lang, clamped)}
        </span>
      </div>
      <div
        className="meter__track"
        role="meter"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={-100}
        aria-valuemax={100}
        aria-label={label}
      >
        <i style={{ inlineSize: `${Math.abs(ratio - 0.5) * 100}%`, insetInlineStart: clamped >= 0 ? '50%' : `${ratio * 100}%` }} />
        <span className="meter__center" aria-hidden="true" />
      </div>
    </div>
  )
}
