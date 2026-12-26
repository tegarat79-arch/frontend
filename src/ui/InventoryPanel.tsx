import { num, t } from '../core/i18n.ts'
import { resolveLoc } from '../core/engine.ts'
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

export function InventoryPanel({
  items,
  lang,
}: {
  items: Item[]
  lang: Lang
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
              {group.map((item) => (
                <li key={item.id} className="inventory__item">
                  <div className="inventory__main">
                    <span className="inventory__name">{resolveLoc(item.name, lang)}</span>
                    {item.qty > 1 ? (
                      <span className="inventory__qty" aria-label={t(lang, 'quantity')}>
                        ×{num(lang, item.qty)}
                      </span>
                    ) : null}
                  </div>
                  {item.note ? (
                    <p className="inventory__note">{resolveLoc(item.note, lang)}</p>
                  ) : null}
                  {typeof item.condition === 'number' ? (
                    <div className="inventory__condition" data-low={item.condition < 35}>
                      <span className="inventory__condition-label">{t(lang, 'condition')}</span>
                      <span className="inventory__condition-track">
                        <i style={{ inlineSize: `${item.condition}%` }} />
                      </span>
                      <span className="inventory__condition-value">{num(lang, item.condition)}</span>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
