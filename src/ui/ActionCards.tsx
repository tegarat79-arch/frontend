import type { ReactElement } from 'react'
import { resolveLoc } from '../core/engine.ts'
import { t } from '../core/i18n.ts'
import type { ActionCard, Lang } from '../core/types.ts'
import { Reveal, RevealPanel } from './Reveal.tsx'
import { IconArrowRight, IconBolt, IconChat, IconEye, IconTool } from './icons.tsx'

const KIND_LABEL = {
  say: 'kindSay',
  do: 'kindDo',
  move: 'kindMove',
  use: 'kindUse',
  observe: 'kindObserve',
} as const

const KIND_ICON: Record<ActionCard['kind'], (props: { size?: number }) => ReactElement> = {
  say: IconChat,
  do: IconBolt,
  move: IconArrowRight,
  use: IconTool,
  observe: IconEye,
}

export function ActionCards({
  cards,
  lang,
  disabled,
  onPick,
}: {
  cards: ActionCard[]
  lang: Lang
  disabled: boolean
  onPick: (card: ActionCard) => void
}) {
  if (!cards.length) return null
  return (
    <div className="actions" role="group" aria-label={t(lang, 'actions')}>
      <div className="actions__hint">{t(lang, 'actionsHint')}</div>
      <div className="actions__row">
        {cards.map((card) => (
          <Reveal key={card.id}>
            {({ open, id, handlers }) => (
              <div className="action" data-kind={card.kind}>
                <button
                  type="button"
                  className="action__button"
                  disabled={disabled}
                  aria-describedby={open ? id : undefined}
                  {...handlers}
                  onClick={() => onPick(card)}
                >
                  <span className="action__kind" aria-hidden="true">
                    {(() => {
                      const Kind = KIND_ICON[card.kind]
                      return <Kind size={14} />
                    })()}
                  </span>
                  <span className="action__title">{resolveLoc(card.title, lang)}</span>
                  <span className="action__label">{t(lang, KIND_LABEL[card.kind])}</span>
                </button>
                <RevealPanel id={id} open={open}>
                  <p className="reveal__body">{resolveLoc(card.description, lang)}</p>
                  {card.cost ? (
                    <p className="reveal__cost">
                      <span>{resolveLoc(card.cost, lang)}</span>
                    </p>
                  ) : null}
                </RevealPanel>
              </div>
            )}
          </Reveal>
        ))}
      </div>
    </div>
  )
}
