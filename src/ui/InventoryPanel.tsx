import { resolveLoc } from '../core/engine.ts'
import { num, t } from '../core/i18n.ts'
import { describeItem } from '../core/kit.ts'
import type { ItemCategory, Item, Lang, Loc } from '../core/types.ts'

const CATEGORY: Record<ItemCategory, Loc> = {
  tool: { fa: 'ابزار', en: 'Tools' },
  weapon: { fa: 'سلاح', en: 'Weapons' },
  food: { fa: 'خوراک', en: 'Food' },
  med: { fa: 'درمان', en: 'Medical' },
  doc: { fa: 'مدرک', en: 'Documents' },
  misc: { fa: 'متفرقه', en: 'Misc' },
}

const ORDER: ItemCategory[] = ['weapon', 'tool', 'med', 'food', 'doc', 'misc']

/**
 * The bag is prose, not a spreadsheet.
 *
 * There is no bar and no percentage here on purpose: the player knows only what
 * they have actually checked, and the honest answer for something they have not
 * touched since last night is that they do not know. `onInspect` turns that into
 * an action in the scene, where knowledge is earned.
 */
export function InventoryPanel({
  items,
  lang,
  onInspect,
}: {
  items: Item[]
  lang: Lang
  onInspect?: (item: Item) => void
}) {
  if (!items.length) {
    return <p className="empty">{t(lang, 'inventoryEmpty')}</p>
  }

  return (
    <div className="inventory">
      {ORDER.map((category) => {
        const group = items.filter((item) => item.category === category)
        if (!group.length) return null
        return (
          <section key={category} className="inventory__group">
            <h3 className="inventory__heading">{resolveLoc(CATEGORY[category], lang)}</h3>
            <ul>
              {group.map((item) => {
                const state = describeItem(item, lang)
                return (
                  <li key={item.id} className="inventory__item" data-known={state.known}>
                    <div className="inventory__main">
                      <span className="inventory__name">{resolveLoc(item.name, lang)}</span>
                      {item.qty > 1 ? (
                        <span className="inventory__qty" aria-label={t(lang, 'quantity')}>
                          ×{num(lang, item.qty)}
                        </span>
                      ) : null}
                    </div>

                    <p className="inventory__state" data-band={state.band ?? 'unseen'}>
                      {state.headline}
                    </p>
                    {state.detail ? <p className="inventory__detail">{state.detail}</p> : null}
                    {!state.known ? (
                      <p className="inventory__unchecked">{t(lang, 'uncheckedHint')}</p>
                    ) : null}

                    {/* The note says what the player wrote down; the detail says
                        what the gear is telling them. Showing both repeated the
                        same sentence twice on the canteen and the rebar. */}
                    {item.note && state.known && !state.detail ? (
                      <p className="inventory__note">{resolveLoc(item.note, lang)}</p>
                    ) : null}

                    {onInspect ? (
                      <button
                        type="button"
                        className="inventory__inspect"
                        onClick={() => onInspect(item)}
                      >
                        {t(lang, 'inspect')}
                      </button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
