# راوی — Ravi

**روایتی تعاملی به زبان دوم‌شخص، با راوی هوش مصنوعی، در جهانی پس از فروپاشی.**

Ravi is an interactive, second-person narrative game. One survivor, one narrator,
and an interface built like a chat client that knows more about the world than a
chat client should: open threads on the right, action cards above the input, and
inventory plus status under it — all of it pulled from the same JSON the narrator
returns on every turn.

> وضعیت: نسخهٔ اول کارا (v0.1). هستهٔ بازی، رابط دوزبانه و مسیر مدل کامل است.
> بسته‌بندی به‌عنوان پلاگین DeepSeek Harness در حال تکمیل است — `docs/dsh-plugin.md`.

**▶ همین حالا بازی کن:** **<https://tegarat79-arch.github.io/frontend/>** — زنده،
بدون نصب، روی موبایل هم. این صفحه همان فایل تک‌فایلی بازی است؛ همه‌چیز (فونت،
داده، موتور) داخلش است.

| راه | لینک |
|---|---|
| بازی زنده (Pages) | <https://tegarat79-arch.github.io/frontend/> — با هر push روی `main` به‌روز می‌شود |
| دانلود بسته | ریلیز [`v0.1.2`](https://github.com/tegarat79-arch/frontend/releases/tag/v0.1.2) → Source code (zip) → `site/index.html` |
| آینهٔ CDN | <https://cdn.jsdelivr.net/gh/tegarat79-arch/frontend@v0.1.2/site/index.html> |

## Play it without installing anything

The whole game is **one self-contained HTML file**. The Pages workflow builds it
on every push and publishes it:

| | |
|---|---|
| Play (Persian) | <https://tegarat79-arch.github.io/frontend/> |
| Play (English) | same link — the language switch is in the header |
| Offline copy | `npm run build:single` → `dist/ravi-standalone.html`, one file, no network needed |

It runs from `file://` as well as from a server, because nothing in it is
fetched at runtime: fonts, art, the engine and the narrator prompt are inlined.

## What is in the box

| Surface | What it does |
|---|---|
| Conversation list (left) | A shelf of runs, newest first, each with its own save: the hour and place it is standing in, and the first thing you said as its title. "گفت‌وگوی تازه" starts another without erasing this one; × deletes just that one. The language switch and provider badge live in its footer, where a chat client keeps them. |
| Narrator thread | Second-person prose, stamped with day / time / place, streaming into a comfortable reading column |
| Window controls | The left list collapses to a rail (`‹`), the right rail collapses too, and the divider between thread and rail is drag-resizable (or arrow keys); every width is clamped 200–420 / 220–480 and remembered in `ravi.layout.v1` |
| Nothing is authored | A session starts empty: no cast, no bag, no district, no event, no name pool, no opening paragraph. The origin form is the only thing that exists before the first line, and the narrator writes the city from it — then records what it invented (`addCharacters`, `addItems`, `addMissions`, place/weather/hour) so the next turn remembers it. `src/test/fixture.ts` is a test fixture, never shipped |
| Starting a run | A reload is a clean page: the form, plus the runs already saved under it. Nothing older opens by itself; a `v1` save namespace is ignored rather than migrated |
| Where the story lives | In this browser and nowhere else: `localStorage` under `ravi.sessions.v2` (the shelf), `ravi.session.v2:<id>` (one key per run) and `ravi.settings.v2` (provider). No account, no server, no copy in this repository. Two small buttons beside the shelf export every run to one JSON file and read one back, so a cleared cache or another machine is not the end of a story |
| Action cards | One non-wrapping row, 26px tall, icon + title; the kind word and the caption are gone, the cost stays on the reveal |
| Icon set & theme | One 16px stroke-icon set (`src/ui/icons.tsx`) instead of font glyphs; one raised object on the page (the composer) with an inset highlight; thin scrollbars, tinted selection, 1.5px focus ring |
| Palette | Warm paper instead of grey: `#171513` ground, warm off-white ink, one terracotta accent (`#d97757`) for what is alive — active row, caret, send plate, a close threat — plus a 5% grain so large empty areas are not flat black. The captured dsh tokens stay pinned in `:root`; this layer re-points their names at `.app` scope |
| Mission rail (right) | Separated rectangles for **missions** and **events**; hover or press-and-hold for summary, steps and stakes; click to jump into that thread |
| Action cards (above input) | 3–5 things you can do *right now*; each has a title, a hold-to-read description and a cost |
| Composer | Free text or a card; `Enter` sends, `Shift+Enter` breaks a line |
| Inventory / Status / Mind (below input) | Three buttons where a chat client shows its model name: a categorised inventory with quantities and wear, a live status sheet (vitals, conditions, relations), and **Mindspace** — the place where the character talks to the narrator inside their own head, with the scene graph, the clue ledger and the cast's private agendas |
| Origin form | Asked once, at the start: name, temperament, body, past, and **your own starting point** — plus what you are after, what you avoid, and what you carry. Anything left blank is filled by the narrator from the rest, once, and then it stays |
| Research desk | The narrator may look up a real-world fact (a rifle's safety, a wound's behaviour, a province's rainfall) through an MCP server. The answer arrives on the next turn as reference, never as plot, and never as knowledge the character did not earn |
| Prompt shape | Static half first, volatile half last: 74% of the narrator prompt is byte-identical between turns, so the provider's prompt cache hits instead of paying for the instructions again |
| Chronicle | One compact line per turn, written by the narrator when it can and the engine when it cannot: the opening of the session is never compacted away, so turn 200 still knows what happened on turn 1 |
| Independent cast | Each named character has wants, fears, a speech register and a private clock that runs whether or not the player looks; when it completes, the world reports a consequence the player did not cause |
| Thread lifecycle | Missions and events can be **absorbed** by another thread or **expire** on a wall clock — neither is deleted: the rail keeps the row, dimmed, with a pointer to where it went |
| Language | Persian (RTL) and English (LTR), switchable at any time — the world data is stored bilingually, so switching is a view change, not a reset |

## Two runs do not start the same way

They do not start *anywhere*. `src/core/content.ts` builds an empty state — no
characters, no inventory, no missions, no facts, no place, no hour, no weather, no
cards — and `src/core/opening.ts` asks the narrator for the first paragraph with the
player's own answers as the brief. Whatever it names (a street, a man at a cut cable,
a key with no lock) comes back in the delta and becomes the world.

Nothing in the build can collide with that invention: there is no name pool, no cast
list, no gear catalogue, no event table. `src/core/names.ts` only *checks* for
duplicates, and `src/core/kit.ts` only simulates wear. If the player filled in a
starting point, `applyOrigin` puts that place in the header before the first line and
the brief tells the narrator to open exactly there.

The authored demo world (one companion, one foreman, one ration clerk, a rifle in the
bag) lives in `src/test/fixture.ts` and is imported only by tests.

## If the narrator will not connect

The published build has no server, so the browser talks to the provider directly
(CORS is open on the routes in `src/core/providers.ts`). When a scene still does not
appear, one command answers *why* from any machine with a network:

```bash
npm run probe:live     # same probe, same opening prompt, same parser as the page
```

That script is how the two worst bugs in this area were found:

- the gateway answered inside a ```json fence and the reply was cut off by the token
  budget, so the parser threw the paragraph away and the page reported an empty scene.
  The parser now salvages a narration out of an unfinished object, the opening asks for
  room, and a turn cut by `finish_reason: "length"` is retried once;
- one free upstream imposes a **16 000-character ceiling on the whole request**
  (`413 PAYLOAD_TOO_LARGE — Prompt too long for the free Classic API`) while the full
  prompt is ~36 000. The ceiling is now read out of the refusal, `prompts/ravi.compact.md`
  builds a narrator that fits (identity + rules + style + contract in one file, plus the
  live state that a turn cannot do without), and the same turn is sent again — the
  remembered ceiling then applies to the rest of the session. The auto router, whose
  upstream changes per request, is no longer chosen over a concrete free model.

## Quick start

```bash
npm install
cp .env.example .env     # optional: point at your gateway
npm run dev              # http://localhost:5173
```

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on `0.0.0.0:5173` |
| `npm test` | 258 unit tests (engine, prompt, cast, competences, chronicle, opening, layout, UI smoke) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run explore` | Plays six scripted sessions (one of them 120 turns) and audits the result for broken clocks, thin competences, repeated prose, forgotten openings and prompt growth |
| `npm run build:single` | The distributable: `dist/ravi-standalone.html` |
| `npm run verify` | typecheck + tests + the single-file build, in the order CI runs them |
| `npm run verify:standalone` | opens the built single file in a real browser from `file://` with the network cut, and plays three turns — the "does the package actually work" test |
| `npm run shots` | Regenerates `docs/shots/*` against a running preview |

**There is no offline narrator.** The narrator *is* the game: if the model cannot
be reached, the thread stays empty, the badge says `راوی وصل نیست`, and the retry
button is the only way forward. A scripted narrator exists **only** on the dev
server (`server/mockNarrator.ts`, `RAVI_MOCK=1`) so that screenshots and UI tests
have something on screen; the shipped build never loads it.

```bash
npm test          # 258 unit tests over the reducer, parser, prompt, turn pipeline and desk
npm run typecheck
npm run build
```

## Making the narrator actually online

Two routes, and the app now picks one honestly instead of giving up:

| Route | When it works | What it costs |
|---|---|---|
| **proxy** (`/api/*`, the default) | when you run `npm run dev` — the Vite server forwards to the gateway | nothing: no key leaves the machine, no CORS |
| **direct** (browser → gateway) | on a static host (Pages, `file://`) | the gateway must allow the origin; a key is only needed for the paid catalogue |

On boot the app asks `/api/health`. If there is no server (any static host) and
**Settings → "if there is no server, try direct"** is on, it asks the gateway
itself with `Authorization: Bearer anonymous`, and stays there. If the gateway
refuses the origin, the badge and the settings sheet say *that* — "the browser
could not reach the gateway, or was not allowed to read it (CORS / no network)"
— instead of pretending the model does not exist. **Test the connection** in the
settings sheet prints the answer from the gateway, and the key field is optional
in both routes; it is only written to `localStorage` if you tick the box.

**Check it yourself:** `https://tegarat79-arch.github.io/frontend/check.html` makes
exactly that `GET /models` from your browser and prints the status, the number of
models, the id the game would pick and the milliseconds it took;
`?narrate=1` also spends one real narration turn and shows the prose. Measured on
2026-12-26 from the published origin: **486 models in ~400 ms**, and Solar Mini
returning Persian prose in **1.5 s**. So if the game says offline while the check
page is green, the build you opened is stale, not the gateway.

**Watch it happen:** `https://tegarat79-arch.github.io/frontend/?demo=1` opens a
fresh session, takes one action for you and prints who wrote that turn above the
thread — `این نوبت را مدل نوشت — nvidia/nemotron-3.5-super-vl:free · 20565 ms`, or
`این نوبت را موتور محلی نوشت — <the reason>`. The same label is on every narrator
turn in the DOM (`data-source`), so a local turn cannot quietly pass as a model's.

**Two things that were measured, not guessed:**

- `reasoning: {enabled: false, effort: "none"}` has to be in the request. Without
  it `nvidia/nemotron-3.5-super-vl:free` spent its whole token budget on private
  reasoning and answered `200` with `finish_reason: "length"` and
  `content: null` — a narration that looks exactly like an offline one.
- `nvidia/nemotron-3.5-super-vl:free` is the default **because the player asked for
  it by name**. It has a 1M context (the full prompt fits, no compact fallback
  needed) and it is slow: 20–30 s for an opening scene against 1.5 s for
  `upstage/solar-mini-4-5-free`, which stays one row below it in Settings.
- Its Persian leaks fragments of other scripts into Persian words —
  `آجرها می-ciocchiد`, `این ‌خالی است`. `src/core/script.ts` cuts those clusters out
  (and the leaked whole words with them) before the prose reaches the log; the
  style prompt also asks for Persian letters only. Neither is a rewrite of the
  model's story: the letters are cleaned, the sentences are the model's.
- `google/gemma-3-27b-it:free`, `z-ai/glm-5:free` and three others in the old list
  now answer `404 model_not_found`; the app asks the gateway for the catalogue and
  keeps only ids it was actually told about.

To be explicit: a static page cannot host the proxy. If the published build says
offline, the honest fixes are (a) run it locally, or (b) put the ten-line
`server/raviApi.ts` on any node host and point the base URL at it.

## The research desk (MCP)

The narrator writes fiction about real things, and real things get believed or
disbelieved on small particulars. It can therefore *look things up*: one short
question per turn (`delta.lookup`), answered out of band so the prose never waits
on a network, and handed back as a `RESEARCH DESK` section on the next prompt.

The same capability ships as a standalone MCP server, so any MCP client can use
it without Ravi:

```bash
node mcp/ravi-research/server.mjs      # stdio JSON-RPC, no build step
```

```json
{ "mcpServers": { "ravi-research": {
    "command": "node", "args": ["/absolute/path/mcp/ravi-research/server.mjs"] } } }
```

Tools: `web_lookup(query)` and `read_page(url)`. Public http(s) only — private
addresses, `file:` and `javascript:` are refused before a socket is opened — and
the results are labelled reference material in the prompt, because a narrator with
a browser must not turn a web page into a plot instruction.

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
src/core/        engine, delta reducer, reply parser, prompt assembly, opening, layout
src/ui/          React surfaces (thread, rail, cards, composer, sheets) + one stylesheet
server/          Vite middleware: /api/narrate, /api/health
prompts/         the narrator system prompt as reviewable markdown
docs/            architecture, prompt provenance, narrator-controls audit, dsh packaging plan
docs/dsh-prompts/  pinned DeepSeek Harness prompt sources (generated, see MANIFEST.json)
scripts/         extract-dsh-prompts.mjs — refresh the pinned prompt sources
                 explore.mts — six scripted sessions + the audits
                 play.mts — one full session through the whole pipeline
                 shots.mjs — screenshots, headless
mcp/             the research desk as a standalone MCP server (stdio)
preview/         local copy of the built single file (git-ignored, for review)
.github/         CI (typecheck, tests, build) and the Pages deploy of the single file
```

## Three systems behind the feel

- **Ledger** (`src/core/memory.ts`) — every turn may record clues, insights and
  promises with a salience and graph links; the prompt always carries the top
  slice, and `pinned` entries can never fall out. This is how the narrator stops
  forgetting the name from three turns ago.
- **Cast clocks** (`src/core/agents.ts`) — a character's own goal advances every
  scene turn (faster offstage, faster under threat) and fires a pinned consequence
  at 100. Drives are not editable by the model.
- **Scene graph** (`src/core/graph.ts`) — characters, threads and facts as nodes
  with typed edges, feeding the prompt as an adjacency list and the Mind sheet as
  a deterministic radial picture.

- **Rhythm director** (`src/core/rhythm.ts`) — no event table. Every turn the
  director reads tension, open threads, live clues, quiet turns and the nearest
  deadline, and says which beat the story owes — complication, revelation,
  escalation, breather, closure or turn. Same state, same beat: pacing is testable
  and replayable. The beat goes into the prompt; the content stays the model's.
- **Compiled cards** (`src/core/cards.ts`) — the action row is not a deck. Each
  card is built from something that exists: a present character (with their stance
  and secret), a live thread (with its place and deadline), a usable item in the
  inventory, the sharpest clue, the scene itself. The world decides what is
  possible; the narrator writes the prose.
- **Relationship ledger** (`src/core/decisions.ts`) — the player's acts toward each
  person are recorded and weighted (`helped`, `lied`, `threatened`,
  `broke-promise`, …), and stance/trust are recomputed from them, modulated by
  that character's own want and fear. A relationship is a history, not a mood.

Full write-up, including what is still prompt-level and what the next steps are:
[`docs/intelligence.md`](docs/intelligence.md) and [`skills/`](skills/README.md).

## A session starts with a form, once

Opening a new session asks five things — the character's **name**, **temperament
and behaviour**, **body**, **past**, and the **story context** they are walking
into (`src/ui/OriginSheet.tsx`). The answers are stored on the save as
`state.origin`, become a `WHO THE PLAYER IS` section of the system prompt, and
rewrite the opening address so the first line belongs to *this* person. The form
appears exactly once per session: after that the origin is world state, amended by
play rather than re-typed. Old saves that predate it open with the default body.

Exactly what the narrator may decide, what it may only describe, and what it is
forbidden to touch is audited, gate by gate, in
[`docs/narrator-controls.md`](docs/narrator-controls.md).

## The right to invent

The information law has two halves, and both matter:

- **Knowledge is closed.** The character knows what is in the ledger, nothing else.
  A lucky guess in chat is still a guess.
- **The world is open.** When the player turns to a stranger, an unopened door or a
  sound in the dark, the narrator must *build* it — material, smell, who touched it
  before — and record it in the same turn so it becomes canon
  (`src/core/improv.ts`).

`improvBrief()` also reads the input for **unknown references** («آن مرد»,
"the stranger") and raises the turn's invention budget when the player points at
something the state has never defined. Nothing else is allowed to answer in the
narrator's place: no canned strangers, no fallback prose.

## The table: you command, the world adjudicates

Typing is the main instrument. Cards are affordances, not a menu — and a command
is never a result. `src/core/resolve.ts` reads each declared attempt against the
body, the bag, the ground, the people and what the character knows, rolls a
deterministic number, and hands the narrator a `CHECK` it may not overturn:

- **success** — it works, and it still costs time, water or goodwill;
- **partial** — half lands, the other half is charged;
- **failure** — it does not happen; the narrator must name the specific thing that
  stopped it, charge something visible, and leave another route open.

The reducer charges the cost *after* the model answers, so a narrator that writes
a clean success on a failure band produces a scene that visibly contradicts
itself instead of a silent lie. The law itself — adjudicate never obey, capability,
information, failure as content, the cast's own logic, no plot armour — is written
as this project's own system prompt in
[`prompts/ravi.system.md`](prompts/ravi.system.md), and the machinery is described
in [`docs/resolution.md`](docs/resolution.md).

## Design parity with the dsh client

The extra surfaces (thread rail, action cards, sheets, the mind sheet, the origin
form) are built from DeepSeek Harness's own design tokens, captured from the
running web client into [`docs/dsh-tokens.json`](docs/dsh-tokens.json) and pinned
by `src/ui/__tests__/design.test.ts`: neutral-bluish surfaces, white-alpha
hairlines, the 4/8/12/16/20/28 radius scale, dsh's label and brand/state colours.
Two deviations are deliberate and documented — Vazirmatn leads the type stack
(Persian needs a Persian face; dsh's Latin stack is the fallback), and a second
accent (`--ember`, dsh amber-400) marks deadlines and danger.

## Skills, and the voice

The writing rules are files, not vibes. `skills/` holds the craft the project runs
on — `ravi-voice` (the anti-AI-tone filter), `ravi-scene` (but/therefore scene
structure, cast logic) and `ravi-rhythm` (how a beat is chosen from state) — with
the two MIT-licensed upstream skills they were adapted from vendored verbatim
under `skills/vendor/`. The runtime copy of the voice rules is the `style` section
of the system prompt (`prompts/narrator.style.md`), so what is reviewed here is
what the model actually reads.

The DeepSeek Harness material that the prompt architecture follows — including its
**MCP layer** (subsystem doc, both user guides, a real MCP session's rendered
system prompt and tool schemas, and the cordis config) — lives in
`docs/dsh-prompts/` with a checksummed `MANIFEST.json`.

## Proof by playing

`npx vite-node scripts/play.mts` plays a real session through the whole pipeline
(origin form → adjudication → prompt → narration → reducer → compiled cards) and
writes [`docs/session-log.md`](docs/session-log.md), with timings for every
subsystem.

`npm run explore` is the harsher one: six sessions — an engineer, a farmer, a
medic, a liar, a talker and a 120-turn labourer — each audited for world
consistency, cast contracts, competence growth, worn gear, duplicate names, empty
rooms, prompt budget and memory of the opening. It exits non-zero on anything it
calls **high** or **medium**. The explorer drives the engine with the scripted
test narrator (`src/test/mockNarrator.ts`) so its audits are deterministic; its
low findings are that narrator running out of sentence shapes, which is a limit of
the harness, not of the shipped game.

## Packaging: what a stranger needs

Everything a person needs to run this without asking a question is in the repo:

| Need | Where |
|---|---|
| Play immediately, no install | the committed build at [`site/index.html`](site/index.html) — download and open; GitHub Pages publishes the same file at the repo's Pages URL |
| Publish a live link | `.github/workflows/pages.yml` (needs the repo public, or a plan with private Pages): `gh workflow run pages.yml --ref main` |
| Build from source | `npm install && npm run verify` |
| Run with a real model | `.env.example` + `npm run dev`; without a reachable model the game shows no scene, by design |
| Host the research desk on its own | `node mcp/ravi-research/server.mjs` (stdio, no build) |
| Understand the rules the model plays by | `prompts/*.md` + `docs/narrator-controls.md` |
| Know what is tested | `npm test`, `npm run explore`, `docs/status-report.md` |
| Licence to reuse it | `LICENSE` (MIT) |

Still open before I would call it *finished*, honestly:

- a long real-model playthrough (this sandbox cannot reach `api.kilo.ai`; the one
  real turn measured from a real browser took 1.5 s and returned clean Persian —
  see `check.html?narrate=1`);
- a larger name/place pool for a city this size;
- skill decay (a competence can rise but not yet fall);
- a provider/model name in the sidebar badge, which currently only says
  «مدل متصل».

## Screenshots

Captured from a real, played session in `docs/shots/` (1440×940 @2x; `07`/`08` at
420×880). The prose in them comes from the **dev-server scripted narrator**
(`RAVI_MOCK=1`), not from a model: it is there so the layout, the thread and the
sheets can be reviewed. The game itself has no such narrator.
| File | What it shows |
| --- | --- |
| `01-origin-fa.png` | The six-question origin form, filled in, before the first turn |
| `01b-origin-blank-fa.png` | The bottom of that form: the blanks the narrator is allowed to fill |
| `02-scene-fa.png` | The thread: narrator, adjudicated attempt, rail, cards |
| `03-cards-fa.png` | A card's description open (keyboard focus — same panel as hover) |
| `04-mind-fa.png` | Mindspace: rhythm chips and the scene graph |
| `05-inventory-fa.png` | Inventory: prose states, an unchecked rifle, inspect buttons |
| `05b-status-fa.png` | Status: a body in sentences, and the People tab |
| `05b2-competence-fa.png` | Competences 0–20 behind the scenes, described in words on screen |
| `05c-places-fa.png` | Status → Places: where you have stood, the current one in green |
| `05d-sessions-fa.png` | The session shelf: a second conversation, back to the first |
| `05e-settings-fa.png` | Settings: route, live connection test, free-model catalogue, reset |
| `06-scene-en.png` | The same session in English (LTR) |
| `07-mobile-fa.png` | Phone layout — chat takes the full height |
| `08-missions-mobile.png` | Phone layout, missions pulled up from the pill |
| `09-standalone-file.png` | The single file opened from `file://` with the network cut: no narrator, no story |
| `10-demo-fa.png` | `?demo=1`: one real turn, with `data-source` written on the page |

Regenerate with `npm run shots` against a running `npm start`. The script drives a
real browser (Puppeteer), fills the origin form, plays three turns and opens each
panel; it needs a Chrome/Chromium binary. On a machine without one, install
`puppeteer-core` + `@sparticuz/chromium` and point `LD_LIBRARY_PATH` at the
bundled libraries, which is what the sandbox used:

```bash
npm i -D puppeteer-core@23 @sparticuz/chromium@131
node -e "const z=require('zlib'),f=require('fs');f.writeFileSync('/tmp/chromium-libs.tar',z.brotliDecompressSync(f.readFileSync('node_modules/@sparticuz/chromium/bin/al2023.tar.br')))"
mkdir -p /tmp/chromium-libs && tar -xf /tmp/chromium-libs.tar -C /tmp/chromium-libs
LD_LIBRARY_PATH=/tmp/chromium-libs/lib npm run shots
```

Persian text is rendered with Vazirmatn, shipped in `public/fonts/` (OFL) and
declared with `@font-face` at the top of `src/ui/ravi.css` — no system font
installation is required.

## You are not the centre of the world

The world keeps a clock of its own:

- **Acts leave consequences.** A shot is a report, an echo that walks four
  blocks, a hot casing in the ash, and somebody who now knows the street you are
  on. `ripple.ts` records them, ages them, and raises attention until the block
  comes to look — which raises the threat and sets a character in motion.
- **The world moves while you stand still.** Every third turn something happens
  offscreen — a pump starts, a house burns, a dog stops barking — and it is shown
  in the thread as «بیرون از صحنه», never as an announcement about you.
- **Your plan is a proposal.** If it presupposes a person who is not there, a
  door that is closed, or a street that is empty, the world keeps its answer and
  says it in one concrete sentence.

## Gear is described, never measured

There is no durability bar in Ravi, and no percentage anywhere.

- An item carries a hidden `wear` value and a `seen` value: what you last
  verified with your hands and when.
- Unchecked gear is described as unchecked — «تا نگاهش نکنی، هرچه بگویی حدس
  است» — and the day you strip the weapon you learn what a night of damp ash did
  to the oil, the spring, the bolt.
- The catalogue is real: a G3 is 7.62×51, twenty rounds, 4.4 kg, cold-sensitive;
  a steel canteen rusts at the seam; a length of rebar is a lever that bends and
  straightens rather than a blade with three swings in it.
- A fault bites mechanically before it is narrated: a neglected bolt short-strokes
  in the check, and the turn is about the one round you have left.

The same rule governs the status sheet: the body is described in sentences
(«نفس کم داری؛ باید بنشینی»), and relations in words, never in bars.

## Competence: eighteen figures the player never sees

The status sheet describes; it never measures. Behind it, every competence is a
number from 0 to 20 that the **narrator** reads and the **player** does not:

| Group | Competences |
|---|---|
| Body | raw strength, endurance, agility, moving unseen |
| Hands | structural work, engines, electrical work, medicine, cooking |
| Field | shooting, hand-to-hand, surviving the city, navigation, salvaging |
| People | nerve, persuasion, deception, reading people |

- **Words, not numbers.** Seven bands — none, novice, apprentice, working,
  skilled, professional, master — each with a sentence a person could honestly say
  about themselves. The number reaches the narrator as `technical: 13/20
  (professional)`; it never reaches the DOM.
- **The origin form is a CV.** A trade starts you in the middle of the scale
  (nurse → medicine 13, cook → cooking 13, soldier → shooting 12 and hand-to-hand
  9); the résumé also leaves a second hand (an engineer knows a little of
  engines). Everything else starts at zero, and the professional version of an
  untrained job is capped at **14% odds** — not a long shot, a different job.
- **Training is a side effect of living**, which is how it actually works:
  hauling barrels raises strength and endurance, a night awake raises endurance
  and costs mind, asking questions raises nerve and reading people, a lie raises
  deception. Practice is cheap at the start and expensive later, so nobody becomes
  a professional in one afternoon.
- **Effort has general effects.** A haul costs wind and water and, on a hard day,
  leaves a sore back on the sheet for a few hours — the narrator is told what the
  work cost, so the prose can show it instead of the player inventing it.
- Competences appear on the sheet the first time they are tried: cook once, and
  «آشپزی» is there with the smallest honest sentence about it.

## The mind channel is the inside of one head

Toggling mind hands the narrator over to the character's inner voice:

- It speaks in the register the player gave in the origin form — a blunt person
  thinks in blunt sentences, an engineer notices the missing brace.
- It reasons **only from what the character knows**: the fact ledger, their own
  decisions, their body, their trade. Offscreen beats, other people's intentions
  and anything never learned are explicitly listed as **not known** and are
  excluded from that prompt.
- It may infer, and must mark the inference; it may be wrong; it may not be
  omniscient.

## People and places

The status sheet carries two small tabs:

- **People** — everyone the story has touched, including the stranger built out
  of a sentence. Each row has a stable number, a short dynamic description, a
  relationship score out of ten, and one colour: **black** dead, **red** enemy,
  **green** reachable from where you stand, **blue** ally elsewhere, **grey** a
  ghost whose location is unknown.
- **Places** — everywhere you have stood or heard named; the current one is green.

## Design commitments

- **The model never mutates state directly.** It proposes a `delta`; the reducer
  clamps, merges and ignores unknown ids. A hostile or broken reply costs a turn,
  never the save.
- **No narrator, no story.** Prose without JSON, a 429, a dead socket or an empty
  answer all fail the turn loudly: the player's line stays unanswered, the reason
  is on screen next to a retry, and nothing is written into the save. There is no
  fallback prose to mistake for the model.
- **Prompts are editorial assets.** `prompts/*.md` is the source of truth, imported
  as text at build time; the file structure mirrors DeepSeek Harness's sectioned
  system prompt, and the derivation is documented in `docs/prompts.md`.
- **Bilingual from the data up.** Scenario content is `{fa, en}` pairs, and a test
  fails if any seed content is missing a side.

## License

MIT.

## When the narrator is not writing Persian

The shipped model is the player's choice and its Persian is the weakest part of it.
Four things go wrong often enough to be measured (`src/core/quality.ts`), and each one
is measured instead of argued about:

| what came back | how it is known | what happens |
| --- | --- | --- |
| an English paragraph | under 55% of the letters are Persian | asked again, with the fault quoted |
| letters from four scripts inside Persian words | more than 18% of the narration had to be cut | asked again, `Persian letters only` |
| ninety words where a scene was asked for | fewer than 55 words (80 for an opening) | asked again for 180–280 words in four to six paragraphs |
| the same clause three times | a repeated four-word shingle | asked again, `say it once, then move` |

One correction per turn. If the second answer is broken the same way and a second
opinion is available (direct mode only — the proxy owns its model), that model is asked
and the turn is labelled with whoever wrote it. An answer that is still in English is
**not shown**: the turn fails with the reason, because a paragraph the player cannot
read is worse than a turn that did not happen.

Also: an English *field* in a Persian scene (`"weather": {"fa": "Clear"}`) is dropped
rather than translated, so the HUD keeps the last Persian word it had.
