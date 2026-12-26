/**
 * Prompt assembly for the narrator.
 *
 * The shape follows the sectioned structure DeepSeek Harness uses for its own
 * system prompts (identity → environment → rules → state → output contract),
 * extracted into `prompts/` so the wording is editorial and reviewable instead
 * of being buried in TypeScript. See `docs/prompts.md`.
 */

// Imported as text: the prompt is editorial content, not code.
import contractMd from '../../prompts/narrator.contract.md?raw'
import rulesMd from '../../prompts/narrator.rules.md?raw'
import { resolveLoc } from './engine.ts'
import type { GameState, Lang } from './types.ts'

export const PROMPT_FILES = { rules: rulesMd, contract: contractMd }

export interface PromptBundle {
  system: string
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
}

function langName(lang: Lang): string {
  return lang === 'fa' ? 'Persian (فارسی)' : 'English'
}

function stateBlock(state: GameState, lang: Lang): string {
  const vitals = state.player.vitals
  const conditions = state.player.conditions
    .map((condition) => `${condition.id} (${resolveLoc(condition.title, lang)})`)
    .join(', ')
  const inventory = state.inventory
    .map((item) => `${item.id}×${item.qty} (${resolveLoc(item.name, lang)})`)
    .join(', ')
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
- vitals: health ${vitals.health}, mind ${vitals.mind}, stamina ${vitals.stamina}, hunger ${vitals.hunger}, thirst ${vitals.thirst} (hunger/thirst high = bad)
- conditions: ${conditions || 'none'}
- inventory: ${inventory || 'empty'}
- relations: ${relations || 'none'}
- threads:
  ${missions || 'none'}
- turn: ${state.turn}`
}

function recentThread(state: GameState, lang: Lang): string {
  const tail = state.log.slice(-6)
  return tail
    .map((entry) => {
      const who = entry.role === 'player' ? 'PLAYER' : entry.role === 'narrator' ? 'NARRATOR' : 'SYSTEM'
      return `${who}: ${resolveLoc(entry.text, lang)}`
    })
    .join('\n\n')
}

export function buildSystemPrompt(state: GameState): string {
  const lang = state.lang
  return [
    rulesMd.trim(),
    stateBlock(state, lang),
    contractMd.trim().replaceAll('{{LANG}}', langName(lang)),
  ].join('\n\n---\n\n')
}

export function buildPromptBundle(state: GameState, input: string): PromptBundle {
  const lang = state.lang
  return {
    system: buildSystemPrompt(state),
    messages: [
      { role: 'user', content: `RECENT THREAD\n${recentThread(state, lang)}` },
      { role: 'assistant', content: 'Understood. Continue the scene.' },
      { role: 'user', content: `PLAYER ACTION: ${input}` },
    ],
  }
}
