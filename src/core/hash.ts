/**
 * One deterministic hash for the whole engine.
 *
 * Used for the offline narrator's prose variant, the adjudicator's roll, and the
 * card compiler's tie-breaking. All three used to carry their own copy; a single
 * implementation means a session replays the same way in every subsystem, and a
 * change to the hash is a visible decision rather than a silent drift.
 */
export function fnv1a(text: string): number {
  let value = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index)
    value = Math.imul(value, 16777619)
  }
  return Math.abs(value)
}

/** A 0..1 draw derived from state — never from `Math.random()`. */
export function draw(text: string): number {
  return (fnv1a(text) % 1000) / 1000
}
