/**
 * The reducer. Everything that can change the world passes through here, which
 * keeps three promises: the previous state is never mutated, numbers stay in
 * range, and a malformed model reply can at worst be a no-op — never a crash.
 */

import { inPersian } from './script.ts'
import { resolveLoc } from './loc.ts'
import { recordDecisions } from './decisions.ts'
import { expireThreads, mergeThread } from './missions.ts'
import { rememberFacts, resolveFactList } from './memory.ts'
import { samePerson } from './names.ts'
import type {
  ActionCard,
  CharacterPatch,
  Condition,
  GameDelta,
  GameState,
  Item,
  Mission,
  MissionPatch,
  NarrativeEntry,
  RelationDelta,
  Vitals,
} from './types.ts'

const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min

export { resolveLoc }

export function newId(prefix: string, seed: number): string {
  return `${prefix}-${seed.toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/* ------------------------------------------------------------------ *
 * Delta application
 * ------------------------------------------------------------------ */

function applyVitals(vitals: Vitals, delta: GameDelta['vitals']): Vitals {
  if (!delta) return vitals
  const next: Vitals = { ...vitals }
  for (const key of Object.keys(delta) as Array<keyof Vitals>) {
    const change = delta[key]
    if (typeof change !== 'number') continue
    next[key] = clamp(next[key] + change, 0, 100)
  }
  return next
}

function addItem(inventory: Item[], incoming: Item): Item[] {
  const existing = inventory.find((entry) => entry.id === incoming.id)
  if (!existing) return [...inventory, { ...incoming, qty: Math.max(1, incoming.qty) }]
  return inventory.map((entry) =>
    entry.id === incoming.id
      ? {
          ...entry,
          qty: Math.max(0, entry.qty + Math.max(0, incoming.qty)),
          ...(incoming.wear !== undefined ? { wear: incoming.wear } : {}),
          ...(incoming.seen !== undefined ? { seen: incoming.seen } : {}),
          ...(incoming.model !== undefined ? { model: incoming.model } : {}),
        }
      : entry,
  )
}

function removeItem(inventory: Item[], id: string, qty = 1): Item[] {
  return inventory
    .map((entry) => (entry.id === id ? { ...entry, qty: entry.qty - Math.abs(qty) } : entry))
    .filter((entry) => entry.qty > 0)
}

function upsertMission(missions: Mission[], patch: MissionPatch): Mission[] {
  return missions.map((mission) => {
    if (mission.id !== patch.id) return mission
    return {
      ...mission,
      ...(patch.status ? { status: patch.status } : {}),
      ...(patch.urgency !== undefined ? { urgency: patch.urgency } : {}),
      ...(patch.summary ? { summary: patch.summary } : {}),
      ...(patch.stepDone?.length
        ? {
            steps: mission.steps?.map((step) =>
              patch.stepDone?.includes(step.id) ? { ...step, done: true } : step,
            ),
          }
        : {}),
    }
  })
}

function applyCharacter(
  characters: GameState['characters'],
  patch: CharacterPatch,
): GameState['characters'] {
  return characters.map((character) => {
    if (character.id !== patch.id) return character
    return {
      ...character,
      ...(patch.presence ? { presence: patch.presence } : {}),
      ...(patch.proximity ? { proximity: patch.proximity } : {}),
      ...(patch.alive !== undefined ? { alive: patch.alive } : {}),
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.surname ? { surname: patch.surname } : {}),
      ...(patch.role ? { role: patch.role } : {}),
      ...(patch.nameKnown !== undefined ? { nameKnown: patch.nameKnown } : {}),
      ...(typeof patch.pull === 'number' ? { pull: clamp(patch.pull, 0, 100) } : {}),
      ...(typeof patch.agendaProgress === 'number'
        ? { agenda: { ...character.agenda, progress: clamp(patch.agendaProgress, 0, 100) } }
        : {}),
      ...(patch.agendaNote
        ? { agenda: { ...character.agenda, onComplete: patch.agendaNote } }
        : {}),
    }
  })
}

/**
 * Nobody is scenery.
 *
 * The narrator is allowed to build a stranger out of a sentence, but a name with
 * no wants is a prop: it cannot surprise the player, and it collapses the moment
 * the scene needs it to decide something. So a person who arrives without drives
 * gets the smallest true ones — the ones a person in this city would have after
 * this winter — and an agenda derived from them, so their clock runs even if the
 * narrator never thinks about them again.
 */
function normaliseCharacter(incoming: GameState['characters'][number]): GameState['characters'][number] {
  const fallback = {
    want: {
      fa: 'که آن‌چه از خودش مانده را کسی نگیرد.',
      en: 'to keep the little that is still theirs.',
    },
    fear: {
      fa: 'که مجبور شود چیزی را که دارد بدهد.',
      en: 'being asked to give that little up.',
    },
    speech: {
      fa: 'کم حرف می‌زند و به سؤال قبلی جواب می‌دهد.',
      en: 'speaks little, and answers the question before the one you asked.',
    },
  }
  const drives = {
    want: incoming.drives?.want?.fa || incoming.drives?.want?.en ? incoming.drives.want : fallback.want,
    fear: incoming.drives?.fear?.fa || incoming.drives?.fear?.en ? incoming.drives.fear : fallback.fear,
    ...(incoming.drives?.secret ? { secret: incoming.drives.secret } : {}),
  }
  const agenda =
    incoming.agenda?.title?.fa || incoming.agenda?.title?.en
      ? incoming.agenda
      : {
          id: `${incoming.id}-own`,
          title: drives.want,
          progress: Math.max(0, Math.min(100, incoming.agenda?.progress ?? 0)),
          onComplete: {
            fa: 'بدون اینکه کسی از او بپرسد، دنبال خواستهٔ خودش رفت و چیزی را جابه‌جا کرد.',
            en: 'Acted on their own want without being asked, and moved something in the world.',
          },
        }
  return {
    ...incoming,
    speech: incoming.speech?.fa || incoming.speech?.en ? incoming.speech : fallback.speech,
    drives,
    agenda,
    pull: Number.isFinite(incoming.pull) ? incoming.pull : 20,
  }
}

function addCharacter(
  characters: GameState['characters'],
  incoming: GameState['characters'][number],
): GameState['characters'] {
  if (characters.some((character) => character.id === incoming.id)) return characters
  // One person, one name. A narrator improvising a second «کریم» would make the
  // directory lie, so the duplicate is refused here rather than deduplicated in
  // the UI after the fact. Unnamed strangers are exempt: they are placeholders.
  const named = incoming.nameKnown !== false
  if (named && characters.some((character) => samePerson(character, incoming))) return characters
  return [...characters, normaliseCharacter(incoming)]
}

function applySkill(skills: GameState['player']['skills'], incoming: GameState['player']['skills'][number]) {
  const existing = skills.find((skill) => skill.id === incoming.id)
  if (!existing) return [...skills, incoming]
  return skills.map((skill) =>
    skill.id === incoming.id
      ? { ...skill, ...incoming, level: Math.max(skill.level, incoming.level) }
      : skill,
  )
}

function applyRelation(relations: GameState['relations'], delta: RelationDelta) {
  const known = relations.some((relation) => relation.id === delta.id)
  if (!known) return relations
  return relations.map((relation) =>
    relation.id === delta.id
      ? {
          ...relation,
          stance: clamp(relation.stance + (delta.stance ?? 0), -100, 100),
          trust: clamp(relation.trust + (delta.trust ?? 0), -100, 100),
          ...(delta.note ? { note: delta.note } : {}),
        }
      : relation,
  )
}

export function applyDelta(state: GameState, delta: GameDelta | undefined): GameState {
  if (!delta) return state
  // A Persian run should not be labelled from the model's English leftovers:
  // `weather: {"fa": "Clear", "en": "Clear"}` is what the shipped narrator does when
  // it runs out of Persian. The field is dropped, not translated — the previous
  // weather simply stays, and nothing in the build invents a word for it.
  if (state.lang === 'fa' && delta.scene) {
    const scene = { ...delta.scene }
    if (scene.place && !inPersian(scene.place.fa)) delete scene.place
    if (scene.weather && !inPersian(scene.weather.fa)) delete scene.weather
    delta = { ...delta, scene }
  }

  let next: GameState = {
    ...state,
    player: { ...state.player, vitals: applyVitals(state.player.vitals, delta.vitals) },
    scene: { ...state.scene, ...(delta.scene ?? {}) },
    inventory: state.inventory,
    relations: state.relations,
    missions: state.missions,
    cards: state.cards,
  }

  for (const item of delta.addItems ?? []) {
    next = { ...next, inventory: addItem(next.inventory, item) }
  }
  for (const ref of delta.removeItems ?? []) {
    next = { ...next, inventory: removeItem(next.inventory, ref.id, ref.qty ?? 1) }
  }
  for (const relation of delta.relations ?? []) {
    next = { ...next, relations: applyRelation(next.relations, relation) }
  }
  for (const patch of delta.missions ?? []) {
    next = { ...next, missions: upsertMission(next.missions, patch) }
  }
  for (const patch of delta.missions ?? []) {
    if (patch.mergedInto) next = mergeThread(next, patch.id, patch.mergedInto)
    if (patch.expires) {
      next = {
        ...next,
        missions: next.missions.map((mission) =>
          mission.id === patch.id ? { ...mission, expires: patch.expires } : mission,
        ),
      }
    }
  }

  if (delta.characters?.length) {
    // Patches may name someone who is not in the cast yet only via addCharacters;
    // a patch for an unknown id is ignored rather than creating a ghost.
    next = {
      ...next,
      characters: delta.characters.reduce(
        (characters, patch) => applyCharacter(characters, patch),
        next.characters,
      ),
    }
  }

  // People the world just made concrete — a stranger built out of a sentence.
  for (const person of delta.addCharacters ?? []) {
    next = { ...next, characters: addCharacter(next.characters, person) }
  }

  for (const skill of delta.skills ?? []) {
    next = {
      ...next,
      player: { ...next.player, skills: applySkill(next.player.skills, skill) },
    }
  }

  if (delta.edges?.length) {
    const seen = new Set(next.edges.map((edge) => [edge.from, edge.to, edge.kind].join('|')))
    const additions = delta.edges.filter((edge) => {
      if (edge.from === edge.to) return false
      const key = [edge.from, edge.to, edge.kind].join('|')
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    if (additions.length) next = { ...next, edges: [...next.edges, ...additions] }
  }

  if (delta.decisions?.length) {
    next = recordDecisions(next, delta.decisions)
  }

  next = rememberFacts(next, delta.facts ?? [])
  next = resolveFactList(next, delta.resolveFacts ?? [])

  for (const mission of delta.addMissions ?? []) {
    if (next.missions.some((entry) => entry.id === mission.id)) continue
    next = { ...next, missions: [...next.missions, mission] }
  }

  if (delta.removeConditions?.length) {
    next = {
      ...next,
      player: {
        ...next.player,
        conditions: next.player.conditions.filter(
          (condition) => !delta.removeConditions?.includes(condition.id),
        ),
      },
    }
  }
  for (const condition of delta.addConditions ?? []) {
    const exists = next.player.conditions.some((entry) => entry.id === condition.id)
    next = {
      ...next,
      player: {
        ...next.player,
        conditions: exists
          ? next.player.conditions.map((entry) =>
              entry.id === condition.id ? { ...entry, ...condition } : entry,
            )
          : [...next.player.conditions, condition],
      },
    }
  }

  if (delta.cards?.length) {
    next = { ...next, cards: sanitiseCards(delta.cards) }
  }

  next = {
    ...next,
    scene: { ...next.scene, threat: clamp(next.scene.threat, 0, 3) as 0 | 1 | 2 | 3 },
  }

  // A scene that moved may have walked past a thread's deadline.
  return expireThreads(next)
}

export function sanitiseCards(cards: ActionCard[]): ActionCard[] {
  const seen = new Set<string>()
  const out: ActionCard[] = []
  for (const card of cards) {
    if (!card || typeof card !== 'object') continue
    if (!card.title?.fa && !card.title?.en) continue
    const id = card.id || `card-${out.length + 1}`
    if (seen.has(id)) continue
    seen.add(id)
    out.push({
      id,
      kind: card.kind ?? 'do',
      title: card.title,
      description: card.description ?? card.title,
      prompt: card.prompt ?? card.title,
      ...(card.cost ? { cost: card.cost } : {}),
    })
  }
  return out.slice(0, 3)
}

/* ------------------------------------------------------------------ *
 * Thread + turn bookkeeping
 * ------------------------------------------------------------------ */

export function appendEntry(
  state: GameState,
  entry: Omit<NarrativeEntry, 'day' | 'time' | 'place'> & Partial<Pick<NarrativeEntry, 'day' | 'time' | 'place'>>,
  seed: number,
): GameState {
  const full: NarrativeEntry = {
    id: entry.id || newId('e', seed),
    role: entry.role,
    ...(entry.channel ? { channel: entry.channel } : {}),
    text: entry.text,
    day: entry.day ?? state.scene.day,
    time: entry.time ?? state.scene.time,
    place: entry.place ?? state.scene.place,
    ...(entry.tags ? { tags: entry.tags } : {}),
    // Who wrote it survives the round trip through storage: offline prose has to
    // stay labelled as offline.
    ...(entry.source ? { source: entry.source } : {}),
  }
  return { ...state, log: [...state.log, full] }
}

/** Tick temporary conditions down; drop the ones that expire. */
export function tickConditions(state: GameState): GameState {
  const conditions: Condition[] = state.player.conditions
    .map((condition) =>
      condition.turns === undefined ? condition : { ...condition, turns: condition.turns - 1 },
    )
    .filter((condition) => condition.turns === undefined || condition.turns > 0)
  if (conditions.length === state.player.conditions.length) return state
  return { ...state, player: { ...state.player, conditions } }
}

/** Drift that happens whether or not the model remembers to apply it. */
export function drift(state: GameState): GameState {
  const vitals = state.player.vitals
  const hunger = clamp(vitals.hunger + 2, 0, 100)
  const thirst = clamp(vitals.thirst + 3, 0, 100)
  const stamina = clamp(vitals.stamina - (state.scene.threat > 1 ? 3 : 1), 0, 100)
  const mind =
    thirst > 90 || hunger > 90 ? clamp(vitals.mind - 1, 0, 100) : vitals.mind
  return {
    ...state,
    player: { ...state.player, vitals: { ...vitals, hunger, thirst, stamina, mind } },
  }
}

export function setLang(state: GameState, lang: 'fa' | 'en'): GameState {
  return { ...state, lang }
}
