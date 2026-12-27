/**
 * The affordance compiler.
 *
 * Action cards are not a fixed deck and not a random draw: they are the verbs the
 * current situation actually affords. Each card is built from an entity that is
 * really there — a present character, an open thread with a name and a place, a
 * usable item, a live clue — so the row changes whenever the world does.
 *
 * The model may still replace the row with better cards; this compiler is what
 * runs when it does not, and it is the offline narrator's only card source.
 */

import { resolveLoc } from './loc.ts'
import { isSpent } from './missions.ts'
import type { ActionCard, GameState, Loc } from './types.ts'

/**
 * The compiler may hold five candidates; the row above the composer shows three.
 * Five lets the ranking do its job (a body-need card can outrank a weaker
 * conversational one), and `exactlyThree` in `turn.ts` is what the player sees.
 */
const MAX_CARDS = 5

const t = (fa: string, en: string): Loc => ({ fa, en })

interface Candidate {
  card: ActionCard
  /** Higher wins when trimming to MAX_CARDS. */
  score: number
}

function characterCards(state: GameState): Candidate[] {
  const out: Candidate[] = []
  const present = state.characters
    .filter((character) => character.presence === 'present')
    .sort((a, b) => b.pull - a.pull)
    .slice(0, 2)

  for (const character of present) {
    const name = resolveLoc(character.name, state.lang)
    const relation = state.relations.find((entry) => entry.id === character.id)
    const hostile = (relation?.stance ?? 0) < -20
    const secretFact = state.facts.find(
      (fact) => fact.status !== 'resolved' && fact.links.includes(character.id) && fact.kind === 'secret',
    )

    out.push({
      score: 80 + character.pull / 4,
      card: {
        id: `talk-${character.id}`,
        kind: 'say',
        title: t(`رو به ${name} حرف بزن`, `Speak to ${name}`),
        description: relation
          ? t(
              `موضع او نسبت به تو ${relation.stance} است. لحنش را از همین بخوان، نه از حرفش.`,
              `Their stance toward you is ${relation.stance}. Read the tone from that, not the words.`,
            )
          : t('هنوز چیزی بین شما روشن نیست.', 'Nothing is settled between you yet.'),
        prompt: t(
          `${hostile ? 'با احتیاط' : ''} رو به ${name} می‌گویم: «...»`,
          `I turn to ${name}${hostile ? ', carefully,' : ''} and say: "..."`,
        ),
        ...(hostile ? { cost: t('ریسک', 'A risk') } : {}),
      },
    })

    if (secretFact) {
      out.push({
        score: 70,
        card: {
          id: `press-${character.id}`,
          kind: 'say',
          title: t(`فشار بیاور روی ${name}`, `Press ${name}`),
          description: t(
            'چیزی هست که او نمی‌گوید و تو حالا یک تکه از آن را داری.',
            'There is something they are not saying, and you now hold a piece of it.',
          ),
          prompt: t(
            `به ${name} می‌گویم: «دربارهٔ ${resolveLoc(secretFact.text, state.lang)}. راستش را بگو.»`,
            `I tell ${name}: "About ${resolveLoc(secretFact.text, state.lang)}. Tell me the truth."`,
          ),
          cost: t('اعتماد', 'Trust'),
        },
      })
    }

    if (state.scene.threat >= 2) {
      out.push({
        score: 60,
        card: {
          id: `watch-${character.id}`,
          kind: 'observe',
          title: t(`${name} را زیر نظر بگیر`, `Watch ${name}`),
          description: t('دست‌هایش بیشتر از دهانش حرف می‌زنند.', 'Their hands talk more than their mouth.'),
          prompt: t(
            `بی‌آنکه حرف بزنم، ${name} را زیر نظر می‌گیرم.`,
            `Without speaking, I watch ${name}.`,
          ),
        },
      })
    }
  }
  return out
}

function threadCards(state: GameState): Candidate[] {
  return state.missions
    .filter((mission) => !isSpent(mission))
    .sort((a, b) => b.urgency - a.urgency)
    .slice(0, 2)
    .map((mission) => {
      const title = resolveLoc(mission.title, state.lang)
      const place = resolveLoc(mission.place, state.lang)
      const deadline = mission.expires
      return {
        score: 85 + mission.urgency * 5,
        card: {
          id: `thread-${mission.id}`,
          kind: place ? 'move' : 'do',
          title: place ? t(`راه بیفت سمت ${place}`, `Head for ${place}`) : t(title, title),
          description: mission.summary,
          prompt: place
            ? t(
                `به سمت ${place} راه می‌افتم تا سراغ «${title}» بروم.`,
                `I head for ${place} to follow up on "${title}".`,
              )
            : t(`سراغ «${title}» می‌روم.`, `I go after "${title}".`),
          ...(deadline
            ? {
                cost: t(
                  `مهلت: روز ${deadline.day}، ${deadline.time}`,
                  `Deadline: day ${deadline.day}, ${deadline.time}`,
                ),
              }
            : {}),
        },
      }
    })
}

function inventoryCards(state: GameState): Candidate[] {
  const out: Candidate[] = []
  const vitals = state.player.vitals
  const inventory = state.inventory

  const water = inventory.find((item) => /آب|canteen|water/i.test(`${item.name.en} ${item.name.fa}`))
  if (water && vitals.thirst >= 60) {
    out.push({
      score: 90,
      card: {
        id: `use-${water.id}`,
        kind: 'use',
        title: t('از قوطی آب بنوش', 'Drink from the canteen'),
        description: t(
          `تشنگی‌ات ${vitals.thirst} است. یک قلپ پایین می‌آوردش، ولی آب برنمی‌گردد.`,
          `Thirst is ${vitals.thirst}. A mouthful brings it down; the water does not come back.`,
        ),
        prompt: t('قوطی را باز می‌کنم و یک قلپ کوچک می‌نوشم.', 'I open the canteen and take one small mouthful.'),
        cost: t('یک سهم آب', 'One share of water'),
      },
    })
  }

  const med = inventory.find((item) => item.category === 'med')
  const wounded = state.player.conditions.find((condition) => condition.severity !== 'good')
  if (med && wounded) {
    out.push({
      score: 88,
      card: {
        id: `use-${med.id}`,
        kind: 'use',
        title: t(`از ${resolveLoc(med.name, state.lang)} استفاده کن`, `Use the ${resolveLoc(med.name, state.lang)}`),
        description: t(
          `«${resolveLoc(wounded.title, state.lang)}» تازه است؛ حالا خرجش کن یا بعداً بیشتر.`,
          `"${resolveLoc(wounded.title, state.lang)}" is fresh. Spend it now, or pay more later.`,
        ),
        prompt: t(
          `${resolveLoc(med.name, state.lang)} را باز می‌کنم و روی زخمم می‌گذارم.`,
          `I open the ${resolveLoc(med.name, state.lang)} and put it on the wound.`,
        ),
        cost: t('یک دوز', 'One dose'),
      },
    })
  }

  const weapon = inventory.find((item) => item.category === 'weapon')
  if (weapon && state.scene.threat >= 2) {
    out.push({
      score: 75,
      card: {
        id: `ready-${weapon.id}`,
        kind: 'do',
        title: t(`${resolveLoc(weapon.name, state.lang)} را آماده کن`, `Ready the ${resolveLoc(weapon.name, state.lang)}`),
        description: t(
          'نوکش خم شده؛ اهرم است، نه تیغه — هر جا لازم باشد صافش می‌کنی و کار می‌کند.',
          'The tip is bent. It is a lever, not a blade — straighten it and it keeps working.',
        ),
        prompt: t(
          `${resolveLoc(weapon.name, state.lang)} را در دست می‌گیرم و پشت ستون می‌مانم.`,
          `I take the ${resolveLoc(weapon.name, state.lang)} and stay behind the column.`,
        ),
      },
    })
  }

  return out
}

function clueCards(state: GameState): Candidate[] {
  const clue = state.facts
    .filter((fact) => fact.status !== 'resolved' && (fact.kind === 'clue' || fact.kind === 'insight'))
    .sort((a, b) => b.salience - a.salience)[0]
  if (!clue) return []
  return [
    {
      score: 55,
      card: {
        id: `mull-${clue.id}`,
        kind: 'observe',
        title: t('این را با هم بگذار', 'Put it together'),
        description: clue.text,
        prompt: t(
          `دربارهٔ این فکر می‌کنم: ${resolveLoc(clue.text, state.lang)}`,
          `I turn this over in my head: ${resolveLoc(clue.text, state.lang)}`,
        ),
        cost: t('چند دقیقه', 'A few minutes'),
      },
    },
  ]
}

function sceneCards(state: GameState): Candidate[] {
  const place = resolveLoc(state.scene.place, state.lang)
  const out: Candidate[] = [
    {
      score: 40,
      card: {
        id: 'survey',
        kind: 'observe',
        title: t(`${place} را بخوان`, `Read ${place}`),
        description: t(
          'خروجی‌ها، سایه‌ها، و آن چیزی که تازه جابه‌جا شده.',
          'Exits, shadows, and whatever moved recently.',
        ),
        prompt: t(
          `${place} را از نظر می‌گذرانم: راه‌های خروج، و آنچه تازه تغییر کرده.`,
          `I scan ${place}: the ways out, and what has changed recently.`,
        ),
      },
    },
  ]

  if (state.scene.threat >= 2) {
    out.push({
      score: 82,
      card: {
        id: 'break-line',
        kind: 'move',
        title: t('از خط دید بیرون برو', 'Break the sightline'),
        description: t('هرچه بلندتر بمانی، سایه‌ای که با تو ایستاده دقیق‌ترت می‌بیند.', 'The longer you stand, the better the shadow sees you.'),
        prompt: t('خودم را از خط دید بیرون می‌کشم.', 'I pull myself out of the sightline.'),
      },
    })
  } else if (state.player.vitals.stamina <= 45) {
    out.push({
      score: 60,
      card: {
        id: 'breathe',
        kind: 'do',
        title: t('نفس بگیر', 'Catch your breath'),
        description: t('پشت دیوار بنشین و یک دقیقه چیزی را حرکت نده.', 'Sit behind the wall and move nothing for a minute.'),
        prompt: t('پشت دیوار می‌نشینم و چند نفس عمیق می‌کشم.', 'I sit behind the wall and take a few deep breaths.'),
        cost: t('۱۰ دقیقه', '10 min'),
      },
    })
  }

  return out
}

/**
 * The situational row: at most five cards, always normalised, always derived from
 * what the state actually holds.
 */
export function composeCards(state: GameState): ActionCard[] {
  const candidates = [
    ...threadCards(state),
    ...inventoryCards(state),
    ...characterCards(state),
    ...clueCards(state),
    ...sceneCards(state),
  ].sort((a, b) => b.score - a.score)

  const seen = new Set<string>()
  const out: ActionCard[] = []
  for (const candidate of candidates) {
    if (out.length >= MAX_CARDS) break
    if (seen.has(candidate.card.id)) continue
    if (!candidate.card.title.fa || !candidate.card.title.en) continue
    seen.add(candidate.card.id)
    out.push(candidate.card)
  }

  // A survivor can always look around and always walk away; guarantee at least
  // three affordances so the player is never stuck with an empty row.
  for (const fallback of sceneCards(state).concat(characterCards(state))) {
    if (out.length >= 3) break
    if (seen.has(fallback.card.id)) continue
    seen.add(fallback.card.id)
    out.push(fallback.card)
  }

  return out.slice(0, MAX_CARDS)
}
