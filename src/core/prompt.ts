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

function recentThread(state: GameState, lang: Lang, channel: Channel): string {
  const tail = state.log
    .filter((entry) => (entry.channel ?? 'scene') === channel)
    // In the mind channel the character cannot recall what they never saw: the
    // offscreen bars stay out of the head, exactly like the beats themselves.
    .filter((entry) => channel !== 'mind' || !entry.tags?.includes('offscreen'))
    .slice(-6)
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

export function buildSystemPrompt(
  state: GameState,
  channel: Channel = 'scene',
  attempt?: Attempt,
  /** The player's text, when this prompt is being built for a specific attempt. */
  input = '',
  /** The engine's answer when the player handled a piece of gear this turn. */
  inspection?: Inspection,
): string {
  return promptSections(state, channel, attempt, input, inspection)
    .map((section) => section.text)
    .join('\n\n---\n\n')
}

export function buildPromptBundle(
  state: GameState,
  input: string,
  channel: Channel = 'scene',
  attempt?: Attempt,
  inspection?: Inspection,
): PromptBundle {
  const lang = state.lang
  return {
    system: buildSystemPrompt(state, channel, attempt, input, inspection),
    messages: [
      { role: 'user', content: `RECENT THREAD (${channel})\n${recentThread(state, lang, channel)}` },
      { role: 'assistant', content: 'Understood. Continue.' },
      { role: 'user', content: `PLAYER ACTION (${channel}): ${input}` },
    ],
  }
}
