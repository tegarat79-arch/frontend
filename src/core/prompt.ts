/**
 * Prompt assembly for the narrator.
 *
 * The shape follows the sectioned structure DeepSeek Harness uses for its own
 * system prompts (identity → rules → live state → output contract), extracted
 * into `prompts/` so the wording is editorial and reviewable instead of being
 * buried in TypeScript. See `docs/prompts.md`.
 *
 * Two channels share the assembly; the mind channel swaps the rule section and
 * restricts what the model may change.
 */

// Imported as text: prompts are editorial content, not code.
import compactMd from '../../prompts/ravi.compact.md?raw'
import contractMd from '../../prompts/narrator.contract.md?raw'
import mindMd from '../../prompts/narrator.mind.md?raw'
import systemMd from '../../prompts/ravi.system.md?raw'
import rulesMd from '../../prompts/narrator.rules.md?raw'
import styleMd from '../../prompts/narrator.style.md?raw'
import { castDigest } from './agents.ts'
import { decisionDigest } from './decisions.ts'
import { chronicleDigest } from './chronicle.ts'
import { dossierDigest } from './dossier.ts'
import { gearDigest, inspectionDirective } from './kit.ts'
import { mindDigest } from './mind.ts'
import { skillsDigest } from './skills.ts'
import type { Inspection } from './kit.ts'
import { worldDigest } from './ripple.ts'
import { improvSection } from './improv.ts'
import { graphDigest } from './graph.ts'
import { resolveLoc } from './loc.ts'
import { factDigest } from './memory.ts'
import { originDigest } from './origin.ts'
import { checkDirective } from './resolve.ts'
import type { Attempt } from './resolve.ts'
import { rhythmDirective } from './rhythm.ts'
import type { Channel, GameState, Lang } from './types.ts'

export const PROMPT_FILES = {
  system: systemMd,
  rules: rulesMd,
  style: styleMd,
  mind: mindMd,
  contract: contractMd,
}

export interface PromptBundle {
  system: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
}

const CHANNEL_PREFIX: Record<Channel, string> = {
  scene: 'CHANNEL: scene — you are the world.',
  mind:
    'CHANNEL: mind — the player is speaking to you inside their own head. The scene is paused; only the rules in the next section apply.',
}

function langName(lang: Lang): string {
  return lang === 'fa' ? 'Persian (فارسی)' : 'English'
}

function stateBlock(state: GameState, lang: Lang): string {
  const vitals = state.player.vitals
  const conditions = state.player.conditions
    .map((condition) => `${condition.id} (${resolveLoc(condition.title, lang)})`)
    .join(', ')
  // The bag is described once, in GEAR — with wear, handling and what the player
  // has actually verified. Listing it here as well cost about a thousand
  // characters a turn and told the model the same thing twice.
  const inventory = `${state.inventory.length} item(s) held — see BAG for what is in the bag and how worn it is`
  // Only the relations that carry a decision: a stance still at zero and a trust
  // still at fifty say nothing the model can use about a stranger.
  const relations = state.relations
    .filter((relation) => relation.stance !== 0 || relation.trust !== 50)
    .slice(0, 8)
    .map(
      (relation) =>
        `${relation.id} (${resolveLoc(relation.name, lang)}) stance=${relation.stance} trust=${relation.trust}`,
    )
    .join(', ')
  const missions = state.missions
    .map(
      (mission) =>
        `${mission.id} [${mission.status}, urgency ${mission.urgency}] ${resolveLoc(mission.title, lang)}${
          mission.mergedInto ? ` → merged into ${mission.mergedInto}` : ''
        }${
          mission.expires ? ` (expires day ${mission.expires.day} ${mission.expires.time})` : ''
        }${
          mission.steps?.length
            ? ` — steps: ${mission.steps
                .map((step) => `${step.id}${step.done ? '✓' : '✗'}`)
                .join(' ')}`
            : ''
        }`,
    )
    .join('\n  ')

  return `STATE
- lang: ${lang}
- day ${state.scene.day}, ${state.scene.time}, at ${resolveLoc(state.scene.place, lang)} (threat ${state.scene.threat}/3)
- weather: ${resolveLoc(state.scene.weather, lang) || 'unstated'}
- vitals: health ${vitals.health}, mind ${vitals.mind}, stamina ${vitals.stamina}, hunger ${vitals.hunger}, thirst ${vitals.thirst} (hunger/thirst high = bad)
- conditions: ${conditions || 'none'}
- inventory: ${inventory || 'empty'}
- relations: ${relations || 'none'}
- threads:
  ${missions || 'none'}
- turn: ${state.turn}`
}

function recentThread(state: GameState, lang: Lang, channel: Channel, limit = 6): string {
  const tail = state.log
    .filter((entry) => (entry.channel ?? 'scene') === channel)
    // In the mind channel the character cannot recall what they never saw: the
    // offscreen bars stay out of the head, exactly like the beats themselves.
    .filter((entry) => channel !== 'mind' || !entry.tags?.includes('offscreen'))
    .slice(-limit)
  if (!tail.length) return '(this channel has no history yet)'
  return tail
    .map((entry) => {
      const who =
        entry.role === 'player' ? 'PLAYER' : entry.role === 'narrator' ? 'NARRATOR' : 'SYSTEM'
      return `${who}: ${resolveLoc(entry.text, lang)}`
    })
    .join('\n\n')
}

/**
 * What the prompt is made of, and how big each part may get.
 *
 * A narrator prompt that grows with the session is a narrator that eventually
 * forgets the beginning: the caps are the contract, and `promptReport` is how the
 * tests and the explorer check it. Order is deliberate — who you are, how to
 * answer, what is true this second, and then everything the character knows.
 */
export const PROMPT_CAPS = {
  // +900 for «the world starts empty, and it is yours»: the rule that replaced the
  // authored scenario. It is the first thing the narrator has to know now.
  identity: 12_400,
  channel: 400,
  rules: 5_800,
  style: 7_600,
  rhythm: 1_400,
  verdict: 1_600,
  improv: 2_000,
  gear: 5_500,
  world: 4_500,
  inspection: 1_300,
  state: 2_000,
  competence: 4_500,
  origin: 2_600,
  cast: 3_800,
  ledger: 1_600,
  dossier: 2_200,
  chronicle: 4_200,
  facts: 6_200,
  graph: 3_200,
  mind: 2_600,
  contract: 7_600,
} as const

/** The whole thing. A narrator prompt past this is a narrator losing the start. */
export const PROMPT_TOTAL_CAP = 48_000

export type PromptSectionId = keyof typeof PROMPT_CAPS

export interface PromptSection {
  id: PromptSectionId
  text: string
  chars: number
}

export function promptSections(
  state: GameState,
  channel: Channel = 'scene',
  attempt?: Attempt,
  input = '',
  inspection?: Inspection,
): PromptSection[] {
  const lang = state.lang
  const rules = channel === 'mind' ? `${rulesMd.trim()}\n\n---\n\n${mindMd.trim()}` : rulesMd.trim()
  const decisions = decisionDigest(state, lang)
  // A mind prompt may not carry knowledge the character never acquired, so the
  // ledger it reads has the unwitnessed entries removed before it is rendered.
  const visible =
    channel === 'mind'
      ? { ...state, facts: state.facts.filter((fact) => !fact.offscreen) }
      : state

  const raw: Array<[PromptSectionId, string]> = [
    ['identity', systemMd.trim()],
    ['channel', CHANNEL_PREFIX[channel]],
    ['rules', rules],
    ['style', styleMd.trim()],
    // The output contract is static text, so it belongs *above* the volatile half:
    // everything from the first section to here is byte-identical from turn to
    // turn, which is what makes the provider's prompt cache hit instead of miss.
    ['contract', contractMd.trim().replaceAll('{{LANG}}', langName(lang))],
    ['rhythm', rhythmDirective(state)],
    // The engine's verdict on this attempt. It outranks the prose.
    ['verdict', channel === 'scene' && attempt ? checkDirective(attempt) : ''],
    // Discovery: what the player just pointed at that the world has not built.
    ['improv', channel === 'scene' ? improvSection(state, input) : ''],
    // The gear's real behaviour, and the little the player has actually verified.
    ['gear', channel === 'scene' ? gearDigest(state, lang) : ''],
    // What the world carries because of the player, and what it does regardless.
    ['world', channel === 'scene' ? worldDigest(state, lang) : ''],
    ['inspection', channel === 'scene' && inspection ? inspectionDirective(inspection, lang) : ''],
    ['state', stateBlock(state, lang)],
    // What the hands were trained for. In the mind channel this is the self; in a
    // scene it is a hard limit on professional work.
    ['competence', skillsDigest(state, lang)],
    ['origin', originDigest(state, lang)],
    ['cast', castDigest(state, lang)],
    // The ledger of who was wronged and the directory of places are devices the
    // *world* uses to stay consistent. A head remembering a grudge does not read a
    // table, so the mind channel does not carry them.
    ['ledger', channel === 'scene' && decisions ? `RELATIONSHIP LEDGER (what the player actually did)\n${decisions}` : ''],
    ['dossier', channel === 'scene' ? dossierDigest(state.dossier, lang) : ''],
    ['chronicle', chronicleDigest(state, lang)],
    ['facts', factDigest(visible, lang)],
    ['graph', graphDigest(visible, lang)],
    // The mind channel gets a different universe: only what the head contains.
    ['mind', channel === 'mind' ? mindDigest(state, lang) : ''],
  ]

  // Static first, volatile after — the order is a cache contract, not a taste.
  const STATIC_FIRST: PromptSectionId[] = ['identity', 'channel', 'rules', 'style', 'contract']
  if (raw.some(([id]) => STATIC_FIRST.includes(id))) {
    raw.sort((left, right) => {
      const a = STATIC_FIRST.indexOf(left[0])
      const b = STATIC_FIRST.indexOf(right[0])
      return (a < 0 ? STATIC_FIRST.length : a) - (b < 0 ? STATIC_FIRST.length : b)
    })
  }

  return raw
    .filter(([, text]) => Boolean(text))
    .map(([id, text]) => ({ id, text, chars: text.length }))
}

/**
 * How many characters of this prompt are identical to the previous turn's — the
 * part a provider can cache. Reported by the explorer, asserted by the tests.
 */
export function promptCachePrefix(
  sections: Array<{ id: PromptSectionId; chars: number }>,
): number {
  const STATIC: PromptSectionId[] = ['identity', 'channel', 'rules', 'style', 'contract']
  let total = 0
  for (const section of sections) {
    if (!STATIC.includes(section.id)) break
    total += section.chars
  }
  return total
}

/** Per-section sizes, with the cap each one is held to. Used by tests + explorer. */
export function promptReport(
  state: GameState,
  channel: Channel = 'scene',
  attempt?: Attempt,
  input = '',
  inspection?: Inspection,
): { sections: Array<PromptSection & { cap: number; over: boolean }>; total: number } {
  const sections = promptSections(state, channel, attempt, input, inspection).map((section) => ({
    ...section,
    cap: PROMPT_CAPS[section.id],
    over: section.chars > PROMPT_CAPS[section.id],
  }))
  return { sections, total: sections.reduce((sum, section) => sum + section.chars, 0) }
}

/**
 * A ceiling some free tiers impose on the *whole request*, in characters.
 *
 * Kilo's anonymous catalogue answered a 36 000-character prompt with
 * `413 PAYLOAD_TOO_LARGE — Prompt too long for the free Classic API: 16,000
 * characters max`. The engine does not argue with that: it remembers the number for
 * the rest of the session and sends the compact narrator instead.
 */
let knownCap: number | undefined

export function notePromptCap(chars: number | undefined): void {
  if (chars && chars > 2_000) knownCap = chars
}

export function promptCap(): number | undefined {
  return knownCap
}

/**
 * The ceiling a provider just quoted, if it quoted one.
 *
 * `Prompt too long for the free Classic API: 16,000 characters max (about 4,000
 * tokens)` — the number is the answer to the failure, so it is read out of the text
 * rather than guessed, and the retry is built to fit it.
 */
export function capFromMessage(message: string): number | undefined {
  const chars = /(\d{1,3}(?:[,\s]\d{3})+|\d{4,7})\s*(?:characters|chars)/i.exec(message)
  if (chars?.[1]) {
    const value = Number(chars[1].replace(/[,\s]/g, ''))
    if (Number.isFinite(value) && value >= 2_000) return value
  }
  // Some tiers quote tokens instead. About four characters to a token, and the
  // answer should be smaller than the door, not exactly its width.
  const tokens = /(\d{1,3}(?:[,\s]\d{3})+|\d{3,7})\s*tokens/i.exec(message)
  if (tokens?.[1]) {
    const value = Number(tokens[1].replace(/[,\s]/g, '')) * 4
    if (Number.isFinite(value) && value >= 2_000) return value
  }
  return undefined
}

/**
 * The prompt a small prompt budget can afford.
 *
 * One self-contained file replaces identity + rules + style + contract, then only the
 * live state that a turn cannot do without: the scene, the body, who is in the room,
 * what is in the bag, and what the ledgers say. Optional digests are added while they
 * fit, in the order they are missed when they are gone.
 */
function compactPrompt(state: GameState, channel: Channel, maxChars: number, input: string): string {
  const lang = state.lang
  const parts = [compactMd.trim().replaceAll('{{LANG}}', langName(lang)), CHANNEL_PREFIX[channel]]
  const must = [
    stateBlock(state, lang),
    skillsDigest(state, lang),
    originDigest(state, lang),
  ]
  const optional = [
    castDigest(state, lang),
    gearDigest(state, lang),
    worldDigest(state, lang),
    chronicleDigest(state, lang),
    factDigest(state, lang),
    improvSection(state, input),
  ]
  let total = parts.concat(must).join('\n\n---\n\n').length
  for (const section of must) {
    if (!section) continue
    total += section.length
  }
  const kept: string[] = [...must]
  for (const section of optional) {
    if (!section) continue
    if (total + section.length > maxChars) continue
    kept.push(section)
    total += section.length
  }
  const joined = [...parts, ...kept].filter(Boolean).join('\n\n---\n\n')
  return joined.length <= maxChars ? joined : joined.slice(0, maxChars)
}

export function buildSystemPrompt(
  state: GameState,
  channel: Channel = 'scene',
  attempt?: Attempt,
  /** The player's text, when this prompt is being built for a specific attempt. */
  input = '',
  /** The engine's answer when the player handled a piece of gear this turn. */
  inspection?: Inspection,
  /** A ceiling for this request; when the full prompt would not fit, go compact. */
  options: { maxChars?: number } = {},
): string {
  const sections = promptSections(state, channel, attempt, input, inspection)
  const full = sections.map((section) => section.text).join('\n\n---\n\n')
  const cap = options.maxChars ?? knownCap
  if (!cap || full.length <= cap) return full
  // The verdict and the inspection are engine answers, not atmosphere: they survive
  // the cut even though they are not part of the static half.
  const extra = [
    channel === 'scene' && attempt ? checkDirective(attempt) : '',
    channel === 'scene' && inspection ? inspectionDirective(inspection, state.lang) : '',
  ]
  const compact = compactPrompt(state, channel, cap, input)
  const withExtras = [...extra.filter(Boolean), compact].join('\n\n---\n\n')
  return withExtras.length <= cap ? withExtras : compact.slice(0, cap)
}

export function buildPromptBundle(
  state: GameState,
  input: string,
  channel: Channel = 'scene',
  attempt?: Attempt,
  inspection?: Inspection,
  options: { maxChars?: number } = {},
): PromptBundle {
  const lang = state.lang
  const system = buildSystemPrompt(state, channel, attempt, input, inspection, options)
  // A compact prompt is a small request from end to end: the thread is the other half
  // of what the provider counts, so it is cut to the last three beats as well.
  const compacting = system.length < promptSections(state, channel, attempt, input, inspection).reduce((sum, s) => sum + s.chars, 0)
  const cap = options.maxChars
  const threadRaw = recentThread(state, lang, channel, compacting ? 3 : 6)
  // The provider counts the messages as well as the system prompt, so the room left
  // over is the thread's budget — a compact prompt with a full history in front of it
  // is still a 413.
  const room = cap ? Math.max(400, cap - system.length - 120) : Infinity
  const thread = threadRaw.length > room ? `${threadRaw.slice(0, room)}…` : threadRaw
  return {
    system,
    messages: [
      { role: 'user', content: `RECENT THREAD (${channel})\n${thread}` },
      { role: 'assistant', content: 'Understood. Continue.' },
      { role: 'user', content: `PLAYER ACTION (${channel}): ${input}` },
    ],
  }
}
