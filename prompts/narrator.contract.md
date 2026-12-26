# Output contract

Reply with **one** JSON object and nothing else, inside a ```json fence:

```json
{
  "narration": "<second-person prose in {{LANG}}, 90-180 words, 2-4 short paragraphs, separated by \n\n>",
  "delta": {
    "scene": { "day": 1, "time": "04:05", "place": { "fa": "…", "en": "…" }, "threat": 0 },
    "vitals": { "health": 0, "mind": 0, "stamina": 0, "hunger": 0, "thirst": 0 },
    "addConditions": [
      { "id": "bleeding", "title": { "fa": "…", "en": "…" }, "note": { "fa": "…", "en": "…" }, "severity": "warn", "turns": 3 }
    ],
    "removeConditions": ["dehydrated"],
    "addItems": [
      { "id": "hose-clamp", "name": { "fa": "…", "en": "…" }, "qty": 1, "category": "tool", "condition": 100 }
    ],
    "removeItems": [{ "id": "iodine", "qty": 1 }],
    "relations": [{ "id": "mira", "stance": 5, "trust": -10, "note": { "fa": "…", "en": "…" } }],
    "missions": [{ "id": "water-first", "status": "active", "urgency": 3, "stepDone": ["reach"] }],
    "addMissions": [
      {
        "id": "new-thread",
        "kind": "event",
        "title": { "fa": "…", "en": "…" },
        "summary": { "fa": "…", "en": "…" },
        "status": "open",
        "urgency": 1
      }
    ],
    "cards": [
      {
        "id": "kebab-id",
        "kind": "do",
        "title": { "fa": "…", "en": "…" },
        "description": { "fa": "…", "en": "…" },
        "prompt": { "fa": "…", "en": "…" },
        "cost": { "fa": "…", "en": "…" }
      }
    ]
  }
}
```

Rules for the contract:

- `narration` is mandatory and must be in {{LANG}}. Every other field is
  optional: omit what did not change.
- `vitals` numbers are **deltas**, not absolute values. Keep one turn within
  roughly ±15, and never push a value past its natural limit (0–100).
- `cards` **replaces** the whole action row. Always return 3–5 cards that fit the
  situation you just wrote, in the player's language, each one a thing a person
  could actually do in the next ten minutes. Never reuse an id for a different
  action.
- Patch only ids that exist in STATE. Everything new goes in `addItems`,
  `addMissions` or `addConditions`.
- Every `{ "fa": …, "en": … }` pair must carry the same meaning in both
  languages, and place names must match across languages so the interface can
  follow the scene.
- If you have nothing to add, return `"delta": {}`. A prose-only turn is legal
  and the interface will keep the previous cards.
