/**
 * The research desk.
 *
 * What is under test is the *shape* of the narrator's access to the web: public
 * pages only, a short readable answer, and a hard boundary between reference and
 * story. Nothing here needs the network — the fetcher is injected — which is the
 * point: the desk must behave when the web is unavailable, because that is the
 * normal case for a self-hosted game.
 */

import { describe, expect, it, vi } from 'vitest'
import {
  cleanQuery,
  lookUp,
  pageText,
  parseDuckDuckGo,
  parseWikipedia,
  readPage,
  safeUrl,
} from '../../../server/research.ts'
import { addNote, DOSSIER_LIMIT, dossierDigest } from '../dossier.ts'
import { seedState } from '../../test/fixture.ts'
import { buildSystemPrompt } from '../prompt.ts'
import type { NarratorTransport } from '../transport.ts'
import type { GameState } from '../types.ts'
import { play } from '../../test/play.ts'

const LITE = `
<table>
  <tr><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FZastava_M70&amp;rut=x" class="result-link">Zastava M70 - Wikipedia</a></td></tr>
  <tr><td class="result-snippet">The Zastava M70 is a rifle patterned on the AK-47, with a <b>safety lever</b> on the right side.</td></tr>
  <tr><td><a rel="nofollow" href="https://duckduckgo.com/l/?uddg=https%3A%2F%2Flocalhost%2Fsecret" class="result-link">Private thing</a></td></tr>
</table>`

const CLASSIC = `
<div class="result">
  <a rel="nofollow" class="result__a" href="https://example.org/z3">Z3 safety catch — field manual</a>
  <a class="result__snippet">The catch has two positions; the upper one blocks the trigger.</a>
</div>`

const PAGE = `<html><head><title>Z3 field manual</title><style>p{color:red}</style></head>
<body><script>alert('nope')</script><main><p>The safety catch rotates ninety degrees.</p>
<p>It is stiff when the rifle is cold.</p></main></body></html>`

const fakeFetch = (body: string, ok = true) =>
  vi.fn(async () => ({ ok, text: async () => body }) as unknown as Response)

describe('the desk refuses more than it accepts', () => {
  it('takes public http(s) and nothing else', () => {
    expect(safeUrl('https://en.wikipedia.org/wiki/Water')).toBe(
      'https://en.wikipedia.org/wiki/Water',
    )
    expect(safeUrl('http://example.org/a?b=1')).toBe('http://example.org/a?b=1')
    for (const bad of [
      'file:///etc/passwd',
      'javascript:alert(1)',
      'http://127.0.0.1:5173/api/health',
      'http://localhost/',
      'http://10.0.0.4/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data/',
      'http://service.internal/',
      'not a url',
    ]) {
      expect(safeUrl(bad)).toBeUndefined()
    }
  })

  it('keeps a query short and on one line', () => {
    expect(cleanQuery('  how   does\na Z3 safety   work ')).toBe('how does a Z3 safety work')
    expect(cleanQuery('x'.repeat(400)).length).toBe(160)
  })
})

describe('reading search results', () => {
  it('parses the lite layout and drops wrapped private links', () => {
    const hits = parseDuckDuckGo(LITE)
    expect(hits).toHaveLength(1)
    expect(hits[0]!.title).toBe('Zastava M70 - Wikipedia')
    expect(hits[0]!.url).toBe('https://en.wikipedia.org/wiki/Zastava_M70')
    expect(hits[0]!.snippet).toContain('safety lever')
  })

  it('parses the classic layout', () => {
    const hits = parseDuckDuckGo(CLASSIC)
    expect(hits[0]!.url).toBe('https://example.org/z3')
    expect(hits[0]!.snippet).toContain('blocks the trigger')
  })

  it('falls back to a wikipedia payload', () => {
    const hits = parseWikipedia({
      query: {
        pages: {
          '1': { title: 'Safety (firearms)', extract: 'A safety blocks the trigger.', fullurl: 'https://en.wikipedia.org/wiki/Safety_(firearms)' },
        },
      },
    })
    expect(hits[0]!.title).toBe('Safety (firearms)')
    expect(hits[0]!.url).toContain('Safety_')
  })

  it('keeps page text and throws away scripts and styles', () => {
    const text = pageText(PAGE)
    expect(text).toContain('ninety degrees')
    expect(text).toContain('stiff when the rifle is cold')
    expect(text).not.toContain('alert')
    expect(text).not.toContain('color:red')
  })
})

describe('a lookup, end to end, with the web injected', () => {
  it('returns a short answer with sources', async () => {
    const fetchImpl = vi.fn(async (url: string | URL | Request) => {
      const target = String(url)
      if (target.startsWith('https://lite.duckduckgo.com')) return { ok: true, text: async () => LITE } as Response
      return { ok: true, text: async () => PAGE } as Response
    }) as unknown as typeof fetch

    const note = await lookUp('Z3 safety catch', { fetch: fetchImpl, limit: 200, now: () => 7 })
    expect(note?.query).toBe('Z3 safety catch')
    expect(note?.answer).toContain('ninety degrees')
    expect(note?.answer.length).toBeLessThanOrEqual(200)
    expect(note?.sources[0]).toContain('wikipedia')
    expect(note?.at).toBe(7)
  })

  it('says nothing rather than failing when the web is gone', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    await expect(lookUp('anything', { fetch: fetchImpl })).resolves.toBeUndefined()
    expect(await readPage('https://example.org/', { fetch: fakeFetch('', false) as unknown as typeof fetch })).toBe('')
    expect(await readPage('http://127.0.0.1/', { fetch: fakeFetch('x') as unknown as typeof fetch })).toBe('')
    expect(await lookUp('   ')).toBeUndefined()
  })
})

describe('the desk in play', () => {
  const dossier = (query: string, answer: string) => ({
    query,
    answer,
    sources: ['https://example.org'],
    at: 1,
  })

  it('keeps six notes, newest last, and replaces a repeated question', () => {
    let notes = addNote(undefined, dossier('a', 'one'))
    for (const key of ['b', 'c', 'd', 'e', 'f', 'g']) notes = addNote(notes, dossier(key, key))
    expect(notes).toHaveLength(DOSSIER_LIMIT)
    expect(notes![0]!.query).toBe('b')
    const again = addNote(notes, dossier('c', 'newer'))
    expect(again).toHaveLength(DOSSIER_LIMIT)
    expect(again!.at(-1)!.answer).toBe('newer')
    expect(addNote(notes, undefined)).toBe(notes)
    expect(addNote(notes, dossier('', '   '))).toBe(notes)
  })

  it('reads as reference, not as state', () => {
    const digest = dossierDigest([dossier('a Z3 safety', 'The catch rotates ninety degrees.')])
    expect(digest).toContain('RESEARCH DESK (reference only')
    expect(digest).toContain('ninety degrees')
    expect(digest).toContain('they win')
    expect(dossierDigest([])).toBe('')
  })

  it('lands on the next prompt, after the turn that asked for it', async () => {
    const asked: string[] = []
    const transport: NarratorTransport = async () =>
      ({
        raw: JSON.stringify({
          narration: 'دستت می‌لرزد.',
          delta: { lookup: 'how a Z3 safety catch works' },
        }),
        source: 'model',
      }) as unknown as Awaited<ReturnType<NarratorTransport>>

    const { state } = await play(seedState('fa', 9), 'به تفنگ دست می‌زنم.', undefined, {
      transport,
      now: () => 1000,
      research: async (query) => {
        asked.push(query)
        return dossier(query, 'The catch rotates ninety degrees.')
      },
    })

    expect(asked).toEqual(['how a Z3 safety catch works'])
    expect(state.dossier?.[0]?.answer).toContain('ninety degrees')
    // The prompt that produced this turn could not have contained it.
    const after = buildSystemPrompt(state, 'scene')
    expect(after).toContain('RESEARCH DESK')
  })

  it('survives a desk that throws, and needs one to exist at all', async () => {
    const transport: NarratorTransport = async () =>
      ({
        raw: JSON.stringify({ narration: 'در باز می‌شود و بادِ سردی از راهرو می‌آید.', delta: { lookup: 'q' } }),
        source: 'model',
      }) as unknown as Awaited<ReturnType<NarratorTransport>>

    const broken = await play(seedState('fa', 10), 'گوش می‌دهم.', undefined, {
      transport: transport as NarratorTransport,
      now: () => 1,
      research: async () => {
        throw new Error('no route')
      },
    })
    expect(broken.state.dossier).toEqual([])

    const deskless = await play(seedState('fa', 11), 'گوش می‌دهم.', undefined, {
      transport: transport as NarratorTransport,
      now: () => 1,
    })
    expect(deskless.state.dossier).toEqual([])
  })

  it('does not leak into the ledger', async () => {
    const state: GameState = { ...seedState('fa', 12), dossier: [dossier('q', 'A fact from a page.')] }
    expect(state.facts.some((fact) => fact.text.fa.includes('page'))).toBe(false)
    expect(buildSystemPrompt(state, 'scene')).toContain('A fact from a page.')
  })
})
