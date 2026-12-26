/**
 * Consequences in flight.
 *
 * The player is not the centre of the world; they are a source of disturbance
 * in it. A shot is not only a hit or a miss — it is 7.62 going off in a street
 * of concrete: an echo that walks four blocks, a casing that stays where it
 * fell, and people who now know roughly where you are. This module turns what
 * the player did into those three things, ranks them, and lets them decay.
 *
 * Everything here is deterministic (`state.seed:turn`), so a session replays
 * identically, and the results are handed to the narrator as facts it may not
 * overrule — the prose can describe the echo, it cannot decide nobody heard it.
 */

import { makeFact } from './memory.ts'
import { advanceClock } from './missions.ts'
import { resolveLoc } from './loc.ts'
import type { Attempt } from './resolve.ts'
import type { GameState, Lang, Loc, Ripple } from './types.ts'

export type RippleSource = 'shot' | 'shout' | 'force' | 'run' | 'quiet'

export function sourceOf(input: string): RippleSource {
  // «نفس می‌کشم» is not gunfire: the verb alone is not enough, the act has to be
  // named. This is why the source is read from words and not from a vibe.
  if (/شلیک|تیراندازی|تیر می‌زنم|گلوله|fire a|fire the|open fire|shoot/i.test(input)) return 'shot'
  if (/فریاد|داد می‌زنم|جیغ|صدا می‌زنم|shout|yell|scream|call out/i.test(input)) return 'shout'
  if (/می‌شکنم|لگد|اهرم|میلگرد|می‌زنم|break|kick|smash|pry|swing/i.test(input)) return 'force'
  if (/می‌دوم|فرار|بدو|run|sprint|flee/i.test(input)) return 'run'
  return 'quiet'
}

const LOUDNESS: Record<RippleSource, number> = {
  shot: 92,
  shout: 52,
  force: 64,
  run: 26,
  quiet: 0,
}

/** How much of the attempt's outcome actually happened, as a multiplier. */
function realisation(attempt: Attempt | undefined): number {
  if (!attempt) return 1
  if (attempt.outcome === 'success') return 1
  if (attempt.outcome === 'partial') return 0.8
  // A failure still made a noise: the shout was shouted, the shot went somewhere.
  return 0.7
}

const SOUND_LINE: Record<RippleSource, Loc> = {
  shot: {
    fa: 'صدای شلیک از دیوارهای بتنی برگشت و سه بار دورتر شد؛ بعد سکوتی آمد که از خود صدای شلیک بدتر است.',
    en: 'The shot came back off the concrete and walked away three times; the silence behind it is worse than the noise.',
  },
  shout: {
    fa: 'صدایت تا سر خیابان رفت و برگشت. کسی که خوابیده بود، دیگر خواب نیست.',
    en: 'Your voice carried to the street’s end and came back. Whoever was asleep is not asleep now.',
  },
  force: {
    fa: 'فلز روی فلز صدا داد — نه بلند، ولی آن‌قدر بلند که در این سکوت فرق کند.',
    en: 'Metal rang on metal — not loud, but loud enough to matter in this quiet.',
  },
  run: {
    fa: 'صدای پاهایت روی خاکستر ماند؛ تا سر کوچه می‌شود شمردشان.',
    en: 'Your boots on the ash left a sound you can count to the corner.',
  },
  quiet: { fa: '', en: '' },
}

const TRACE_LINE: Record<RippleSource, Loc> = {
  shot: {
    fa: 'پوکه داغ روی خاکستر افتاد و همان‌جا ماند. کسی که بعد از تو بیاید، لازم نیست حدس بزند از کدام سمت شلیک شده.',
    en: 'The hot casing fell into the ash and stayed. Whoever comes after you will not have to guess which way the shot came from.',
  },
  shout: {
    fa: 'کلمه‌ها ماندند، مثل چیزی که کسی روی دیوار نوشته باشد.',
    en: 'The words stayed, like something written on a wall.',
  },
  force: {
    fa: 'لبهٔ فلز خم شد و رنگش ترک برداشت؛ ردّش تا فردا می‌ماند.',
    en: 'The metal lip bent and its paint cracked; the mark will still be there tomorrow.',
  },
  run: {
    fa: 'جای پوتین‌ها در خاکستر مانده، به سمت مخزن، نه از آن.',
    en: 'Boot prints sit in the ash, heading for the reservoir, not away from it.',
  },
  quiet: { fa: '', en: '' },
}

/**
 * What this turn puts into the world. Ripples are generated *before* the prose
 * is written, so the narrator writes with the echo already in the room.
 */
export function consequences(
  state: GameState,
  input: string,
  attempt?: Attempt,
): { ripples: Ripple[]; attention: number; heardBy: string[] } {
  const source = sourceOf(input)
  if (source === 'quiet') return { ripples: [], attention: 0, heardBy: [] }

  const factor = realisation(attempt)
  const loudness = Math.round(LOUDNESS[source] * factor)
  const place = state.scene.place
  const ripples: Ripple[] = []

  const sound = SOUND_LINE[source]
  if (sound.fa) {
    ripples.push({
      id: `rip-sound-${state.turn}`,
      kind: 'sound',
      text: sound,
      loudness,
      turn: state.turn,
      // Sound is the shortest-lived and the most urgent thing in the scene.
      ttl: 2,
      ...(place ? { place } : {}),
    })
  }

  const trace = TRACE_LINE[source]
  if (trace.fa) {
    ripples.push({
      id: `rip-trace-${state.turn}`,
      kind: 'trace',
      text: trace,
      loudness: Math.round(loudness * 0.4),
      turn: state.turn,
      ttl: 8,
      ...(place ? { place } : {}),
    })
  }

  // Who is close enough to register it? Presence matters, pull decides who acts.
  const witnesses = state.characters.filter(
    (character) =>
      character.presence !== 'gone' &&
      (character.presence === 'present' || loudness >= 50 || character.pull >= 40),
  )
  if (witnesses.length) {
    const nearest = witnesses[0]!
    ripples.push({
      id: `rip-witness-${state.turn}`,
      kind: 'witness',
      text: {
        fa: `صدای آن، به ${resolveLoc(nearest.name, 'fa')} رسید؛ حالا چیزی را می‌داند که تو نمی‌دانی او با آن چه می‌کند.`,
        en: `It reached ${resolveLoc(nearest.name, 'en')}; they now know something you do not know what they will do with.`,
      },
      loudness: Math.round(loudness * 0.6),
      turn: state.turn,
      ttl: 5,
      ...(place ? { place } : {}),
    })
  }

  return {
    ripples,
    attention: loudness,
    heardBy: witnesses.map((character) => character.id),
  }
}

/** The decay: sound dies first, marks last, knowledge never quite leaves. */
export function ageRipples(state: GameState): GameState {
  const live: Ripple[] = []
  let facts = state.facts
  for (const ripple of state.world.ripples) {
    if (ripple.ttl <= 1) {
      // It stops being live news but it does not stop having happened.
      const already = facts.some(
        (fact) => fact.text.fa === ripple.text.fa || fact.text.en === ripple.text.en,
      )
      if (!already && (ripple.kind === 'trace' || ripple.kind === 'witness')) {
        facts = [
          ...facts,
          makeFact({
            id: `hist-${ripple.id}`,
            text: ripple.text,
            kind: ripple.kind === 'witness' ? 'fact' : 'clue',
            salience: ripple.kind === 'witness' ? 74 : 58,
            ...(ripple.place ? { links: [] } : {}),
          turn: state.turn,
        }),
        ]
      }
      continue
    }
    live.push({ ...ripple, ttl: ripple.ttl - 1 })
  }
  return { ...state, facts, world: { ...state.world, ripples: live.slice(-10) } }
}

/**
 * Attention is not a meter the player sees; it is what decides whether the
 * world comes to look. It also cools when nothing new feeds it.
 */
export function settleAttention(state: GameState): GameState {
  const attention = Math.max(0, Math.round(state.world.attention * 0.82))
  return { ...state, world: { ...state.world, attention } }
}

export interface Stirring {
  state: GameState
  /** Lines the narrator must respect: someone is moving because of you. */
  notices: string[]
}

/**
 * At certain levels the block stops being scenery: someone comes to look, a
 * character's clock jumps forward, and the threat level follows the noise.
 */
export function stir(state: GameState): Stirring {
  const attention = state.world.attention
  if (attention < 35) return { state, notices: [] }

  const notices: string[] = []
  let next = state

  if (attention >= 35) {
    const target = [...state.characters]
      .filter((character) => character.presence !== 'gone')
      .sort((a, b) => b.pull - a.pull)[0]
    if (target) {
      next = {
        ...next,
        characters: next.characters.map((character) =>
          character.id === target.id
            ? { ...character, pull: Math.min(100, character.pull + 8) }
            : character,
        ),
      }
      notices.push(`از سمت صدا، کسی راه افتاده: ${resolveLoc(target.name, 'fa')}`)
    }
  }

  if (attention >= 70 && state.scene.threat < 3) {
    next = { ...next, scene: { ...next.scene, threat: Math.min(3, next.scene.threat + 1) as 0 | 1 | 2 | 3 } }
    notices.push('خیابان دیگر خالی نیست؛ نگاه‌ها به سمت منبع صدا برگشته‌اند.')
  }

  return { state: next, notices }
}

/** Does the world have something to say this turn? The prompt section. */
export function worldDigest(state: GameState, lang: Lang): string {
  const attention = state.world.attention
  const mood =
    attention >= 85
      ? { fa: 'محله بیدار شده و به سمت صدا می‌آید', en: 'the block is awake and coming toward the noise' }
      : attention >= 55
        ? { fa: 'کسی حواست را دارد', en: 'someone has your number' }
        : attention >= 30
          ? { fa: 'چند نفر سر بلند کرده‌اند', en: 'a few heads have come up' }
          : { fa: 'هنوز کسی متوجه نشده', en: 'nobody has noticed yet' }

  const lines = state.world.ripples
    .slice(-4)
    .map((ripple) => {
      const age = state.turn - ripple.turn
      const when =
        age <= 0
          ? { fa: 'همین حالا', en: 'just now' }
          : age === 1
            ? { fa: 'یک نوبت پیش', en: 'a turn ago' }
            : { fa: `${age} نوبت پیش`, en: `${age} turns ago` }
      return `· [${ripple.kind} · ${resolveLoc(when, lang)}] ${resolveLoc(ripple.text, lang)}`
    })

  const beats = state.world.beats
    .slice(-2)
    .map((beat) => `· [offscreen · turn ${beat.turn}] ${resolveLoc(beat.text, lang)}`)

  return `WORLD NOW — what the world is carrying, independent of what the player wants
- attention: ${attention}/100 — ${resolveLoc(mood, lang)}
${lines.length ? lines.join('\n') : '· nothing in flight'}
- happening without the player:
${beats.length ? beats.join('\n') : '· nothing yet'}

RULES FOR THE WORLD
- These consequences exist whether or not the player looks. A shot has an echo, a casing, and neighbours; a shout wakes someone; broken metal leaves an edge. Use the specific one from the list, and show one person or animal reacting to it.
- You may add consequences of the same kind, but you may never write that nobody heard, that the sound did not carry, or that the street stayed empty — the engine has already recorded otherwise.
- The world moves on its own schedule. Offscreen beats do not wait to be discovered: weave one in when it is plausible for the place, and let it change what is possible here (a fire, a patrol, a pump, a dead generator).
- The player is a participant, not the axis. Their plan is a proposal. If it presupposes something false — that a person is here, that a door is open, that the street is empty — the world keeps its own answer, and says it in one concrete sentence instead of bending.
- Never award attention back to the player as a convenience. If they want the block quiet again, they have to move, wait, or pay.`
}

/** The time a loud act costs on the clock: the world catching up. */
export function rippleClock(state: GameState): string {
  return advanceClock(state.scene.time, state.world.attention >= 55 ? 4 : 2)
}
