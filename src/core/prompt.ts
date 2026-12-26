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
  // Deliberately no wear figure here: the model must not be handed a number it
  // could then put in the prose. The GEAR section explains what is known.
  const inventory = (() => {
    // The bag fills up over a long session; the STATE line lists the first few
    // and counts the rest, so the prompt does not grow with every spoon.
    const shown = state.inventory.slice(0, 10)
    const rest = state.inventory.length - shown.length
    const listed = shown
      .map(
        (item) =>
          `${item.id}×${item.qty} (${resolveLoc(item.name, lang)}${
            item.seen ? '' : ', unchecked'
          })`,
      )
      .join(', ')
    return rest > 0 ? `${listed} … +${rest} more` : listed
  })()
  const relations = state.relations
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

export function buildSystemPrompt(
  state: GameState,
  channel: Channel = 'scene',
  attempt?: Attempt,
  /** The player's text, when this prompt is being built for a specific attempt. */
  input = '',
  /** The engine's answer when the player handled a piece of gear this turn. */
  inspection?: Inspection,
): string {
  const lang = state.lang
  const rules = channel === 'mind' ? `${rulesMd.trim()}\n\n---\n\n${mindMd.trim()}` : rulesMd.trim()

  const decisions = decisionDigest(state, lang)
  const origin = originDigest(state, lang)
  // A mind prompt may not carry knowledge the character never acquired, so the
  // ledger it reads has the unwitnessed entries removed before it is rendered.
  const visible =
    channel === 'mind'
      ? { ...state, facts: state.facts.filter((fact) => !fact.offscreen) }
      : state

  // Section order matters: the director's beat is read right before the state so
  // the model knows what the scene owes before it writes a line of it.
  return [
    systemMd.trim(),
    CHANNEL_PREFIX[channel],
    rules,
    styleMd.trim(),
    rhythmDirective(state),
    // The engine's verdict on this attempt. It outranks the prose.
    channel === 'scene' && attempt ? checkDirective(attempt) : '',
    // Discovery: what the player just pointed at that the world has not built.
    channel === 'scene' ? improvSection(state, input) : '',
    // The gear's real behaviour, and the little the player has actually verified.
    channel === 'scene' ? gearDigest(state, lang) : '',
    // What the world is carrying because of the player, and what it is doing
    // whether or not the player looks.
    channel === 'scene' ? worldDigest(state, lang) : '',
    channel === 'scene' && inspection ? inspectionDirective(inspection, lang) : '',
    stateBlock(state, lang),
    // What the hands were trained for. In the mind channel this is part of the
    // self; in a scene it is a hard limit on professional work.
    skillsDigest(state, lang),
    origin,
    castDigest(state, lang),
    decisions ? `RELATIONSHIP LEDGER (what the player actually did)\n${decisions}` : '',
    dossierDigest(state.dossier, lang),
    chronicleDigest(state, lang),
    factDigest(visible, lang),
    graphDigest(visible, lang),
    // The mind channel gets a different universe: only what the head contains.
    channel === 'mind' ? mindDigest(state, lang) : '',
    contractMd.trim().replaceAll('{{LANG}}', langName(lang)),
  ]
    .filter(Boolean)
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
