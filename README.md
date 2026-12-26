# راوی — Ravi

**روایتی تعاملی به زبان دوم‌شخص، با راوی هوش مصنوعی، در جهانی پس از فروپاشی.**

Ravi is an interactive, second-person narrative game. One survivor, one narrator,
and an interface built like a chat client that knows more about the world than a
chat client should: open threads on the right, action cards above the input, and
inventory plus status under it — all of it pulled from the same JSON the narrator
returns on every turn.

> وضعیت: نسخهٔ اول کارا (v0.1). هستهٔ بازی، رابط دوزبانه و مسیر مدل کامل است.
> بسته‌بندی به‌عنوان پلاگین DeepSeek Harness در حال تکمیل است — `docs/dsh-plugin.md`.

## What is in the box

| Surface | What it does |
|---|---|
| Narrator thread | Second-person prose, stamped with day / time / place, streaming into a comfortable reading column |
| Mission rail (right) | Separated rectangles for **missions** and **events**; hover or press-and-hold for summary, steps and stakes; click to jump into that thread |
| Action cards (above input) | 3–5 things you can do *right now*; each has a title, a hold-to-read description and a cost |
| Composer | Free text or a card; `Enter` sends, `Shift+Enter` breaks a line |
| Inventory / Status (below input) | Two buttons where a chat client shows its model name: a categorised inventory with quantities and wear, and a live status sheet (vitals, conditions, relations with people and factions) |
| Language | Persian (RTL) and English (LTR), switchable at any time — the world data is stored bilingually, so switching is a view change, not a reset |

## Quick start

```bash
npm install
cp .env.example .env     # optional: point at your gateway
npm run dev              # http://localhost:5173
```

Without a reachable model the game still runs: the deterministic **offline
narrator** keeps the scene moving and the UI honestly labels itself `راوی آفلاین`.

```bash
npm test          # 40 unit tests over the reducer, parser, prompt and turn pipeline
npm run typecheck
npm run build
```

## Model transport

Two paths, both OpenAI-compatible:

1. **Proxy (default).** The browser posts to same-origin `/api/narrate`; the Vite
   middleware (`server/raviApi.ts`) holds the key and calls the gateway. No CORS,
   no key in the browser.
2. **Direct.** In settings, enter a Base URL and a key; the browser calls the
   provider itself. The key lives in memory for the tab and is never written to a
   save file.

Default endpoint is Kilo Gateway (`https://api.kilo.ai/api/gateway`) — the gateway the
[`openkilo`](https://github.com/athulkrishna2015/openkilo) project exposes to
OpenCode. **No personal key is needed**: every `:free` model is served to the
anonymous token (`Authorization: Bearer anonymous`), which is exactly what
openkilo does. A key is optional and only unlocks the paid catalogue. Any
compatible endpoint (DeepSeek, Ollama, vLLM, OpenRouter) works by changing two
fields.

The default narrator is **NVIDIA Nemotron 3.5 Super VL** (`nvidia/nemotron-3.5-super-vl:free`):
120B total / 12B active, multimodal, 1M-token window. It reasons by default, so the
first turn of a session is slower than later ones; switch to a non-reasoning `:free`
id in settings (or `RAVI_MODEL`) if you want snappier turns.

```bash
# .env
RAVI_BASE_URL=https://api.kilo.ai/api/gateway
RAVI_MODEL=nvidia/nemotron-3.5-super-vl:free
# RAVI_API_KEY=...    # optional — not needed for :free models
```

## Repository map

```
src/core/        engine, delta reducer, reply parser, prompt assembly, offline narrator
src/ui/          React surfaces (thread, rail, cards, composer, sheets) + one stylesheet
server/          Vite middleware: /api/narrate, /api/health
prompts/         the narrator system prompt as reviewable markdown
docs/            architecture, prompt provenance, dsh packaging plan
docs/dsh-prompts/  pinned DeepSeek Harness prompt sources (generated, see MANIFEST.json)
scripts/         extract-dsh-prompts.mjs — refresh the pinned prompt sources
```

## Design commitments

- **The model never mutates state directly.** It proposes a `delta`; the reducer
  clamps, merges and ignores unknown ids. A hostile or broken reply costs a turn,
  never the save.
- **A turn always lands.** Prose without JSON, a 429, or a dead socket falls back
  to the offline narrator and leaves a visible reason.
- **Prompts are editorial assets.** `prompts/*.md` is the source of truth, imported
  as text at build time; the file structure mirrors DeepSeek Harness's sectioned
  system prompt, and the derivation is documented in `docs/prompts.md`.
- **Bilingual from the data up.** Scenario content is `{fa, en}` pairs, and a test
  fails if any seed content is missing a side.

## License

MIT.
