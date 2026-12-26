/**
 * The narrator's research desk.
 *
 * A narrator that invents a rifle's safety, a chemical's smell or a city's
 * weather from memory writes something that *sounds* right and is wrong in the
 * small particulars — and small particulars are exactly what makes a scene
 * believable. So the narrator may look things up.
 *
 * Two rules, enforced here rather than promised in the prompt:
 *   1. Reference only. A lookup returns facts about the real world; it never
 *      decides what happens in the story, and it never grants the character
 *      knowledge they did not earn in the scene.
 *   2. No standing reach. Only public http(s) pages, only after a host check, so
 *      a query cannot be turned into a probe of the machine the server runs on.
 *
 * This module is framework-free: the Vite middleware (`raviApi.ts`) and the MCP
 * server (`mcp/ravi-research/server.mjs`) are both thin shells around it.
 */

export interface SearchHit {
  title: string
  url: string
  snippet: string
}

export interface ResearchNote {
  query: string
  /** The condensed answer: what the page actually said, trimmed for a prompt. */
  answer: string
  sources: string[]
  at: number
}

export interface ResearchDeps {
  fetch?: typeof fetch
  signal?: AbortSignal
  /** Characters kept from a page. Enough for a paragraph of usable fact. */
  limit?: number
  now?: () => number
}

const MAX_QUERY = 160
const MAX_PAGE = 60_000
const DEFAULT_LIMIT = 900

/** Hosts a lookup must never touch: the machine, its neighbours, and metadata. */
const PRIVATE_HOST =
  /^(localhost|localhost\..*|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?$|.*\.local$|.*\.internal$)/i

export function cleanQuery(raw: string): string {
  return raw
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY)
}

/**
 * A URL is usable when it is public http(s). Anything else is refused, and the
 * refusal is silent to the story: a narrator that asked for something it cannot
 * have simply does not get an answer.
 */
export function safeUrl(raw: string): string | undefined {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return undefined
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  if (PRIVATE_HOST.test(url.hostname)) return undefined
  return url.toString()
}

function decode(text: string): string {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
}

function stripTags(html: string): string {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * DuckDuckGo's HTML endpoint needs no key and no script. The lite layout puts
 * each result in a table row; the classic layout uses a result block. Both are
 * parsed, because which one you get depends on the day.
 */
export function parseDuckDuckGo(html: string): SearchHit[] {
  const anchors = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map((match) => ({
    attrs: match[1] ?? '',
    inner: match[2] ?? '',
    at: match.index ?? 0,
    length: match[0].length,
  }))

  const hits: SearchHit[] = []
  const push = (rawUrl: string, title: string, snippet: string) => {
    const url = unwrapDuckDuckGo(rawUrl)
    const safe = url ? safeUrl(url) : undefined
    const cleanTitle = stripTags(title)
    if (!safe || !cleanTitle) return
    if (hits.some((hit) => hit.url === safe)) return
    hits.push({ title: cleanTitle, url: safe, snippet: stripTags(snippet).slice(0, 300) })
  }

  // Both layouts mark the title anchor; the text between two title anchors is
  // that result's snippet, which is all the prompt needs.
  const isTitle = (attrs: string) => /class=["']?(result-link|result__a)\b/i.test(attrs)
  const href = (attrs: string) => /href=["']([^"']+)["']/i.exec(attrs)?.[1] ?? ''

  for (const [index, anchor] of anchors.entries()) {
    if (!isTitle(anchor.attrs)) continue
    const next = anchors.slice(index + 1).find((candidate) => isTitle(candidate.attrs))
    const between = html.slice(anchor.at + anchor.length, next ? next.at : anchor.at + 1200)
    push(href(anchor.attrs), anchor.inner, between)
  }

  return hits
}

/** DuckDuckGo wraps outbound links in `/l/?uddg=<encoded>`; unwrap them. */
function unwrapDuckDuckGo(raw: string): string | undefined {
  const absolute = raw.startsWith('//') ? `https:${raw}` : raw
  try {
    const url = new URL(absolute, 'https://duckduckgo.com')
    const target = url.searchParams.get('uddg')
    if (target) return decodeURIComponent(target)
    if (/duckduckgo\.com$/.test(url.hostname) && url.pathname.startsWith('/l/')) return undefined
    return url.toString()
  } catch {
    return undefined
  }
}

/** Wikipedia's plain-text API: the fallback when the HTML endpoint is throttled. */
export function parseWikipedia(payload: unknown): SearchHit[] {
  const record = payload as { query?: { pages?: Record<string, unknown> } } | undefined
  const pages = record?.query?.pages
  if (!pages || typeof pages !== 'object') return []
  return Object.values(pages)
    .map((page) => page as { title?: string; extract?: string; fullurl?: string; key?: string })
    .filter((page) => Boolean(page?.title))
    .map((page) => ({
      title: page.title ?? '',
      url: safeUrl(page.fullurl ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title ?? '')}`) ?? '',
      snippet: (page.extract ?? '').replace(/\s+/g, ' ').slice(0, 300),
    }))
    .filter((hit) => Boolean(hit.url))
}

export function pageText(html: string, limit = DEFAULT_LIMIT): string {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ''
  const body =
    /<main[\s\S]*?<\/main>/i.exec(html)?.[0] ??
    /<article[\s\S]*?<\/article>/i.exec(html)?.[0] ??
    html
  const text = stripTags(body)
  const heading = stripTags(title)
  const joined = heading && !text.startsWith(heading) ? `${heading}. ${text}` : text
  return joined.slice(0, limit)
}

async function searchWith(
  query: string,
  deps: ResearchDeps,
): Promise<{ hits: SearchHit[]; via: string }> {
  const doFetch = deps.fetch ?? fetch
  const signal = deps.signal ?? AbortSignal.timeout(8_000)

  const attempt = async (url: string): Promise<string | undefined> => {
    try {
      const response = await doFetch(url, {
        signal,
        redirect: 'follow',
        headers: {
          // A plain, honest user agent: no pretending to be a browser session.
          'user-agent': 'ravi-research/1.0 (narrative reference lookup)',
          accept: 'text/html,application/json;q=0.9',
        },
      })
      if (!response.ok) return undefined
      return await response.text()
    } catch {
      return undefined
    }
  }

  const lite = await attempt(`https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`)
  if (lite) {
    const hits = parseDuckDuckGo(lite)
    if (hits.length) return { hits, via: 'duckduckgo-lite' }
  }

  const classic = await attempt(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`)
  if (classic) {
    const hits = parseDuckDuckGo(classic)
    if (hits.length) return { hits, via: 'duckduckgo-html' }
  }

  const wiki = await attempt(
    `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
      query,
    )}&gsrlimit=3&prop=extracts|info&exintro=1&explaintext=1&inprop=url&format=json&origin=*`,
  )
  if (wiki) {
    try {
      const hits = parseWikipedia(JSON.parse(wiki))
      if (hits.length) return { hits, via: 'wikipedia' }
    } catch {
      /* a broken JSON body is the same as no answer */
    }
  }

  return { hits: [], via: 'none' }
}

export async function webSearch(query: string, deps: ResearchDeps = {}): Promise<SearchHit[]> {
  const clean = cleanQuery(query)
  if (!clean) return []
  return (await searchWith(clean, deps)).hits.slice(0, 5)
}

export async function readPage(url: string, deps: ResearchDeps = {}): Promise<string> {
  const safe = safeUrl(url)
  if (!safe) return ''
  const doFetch = deps.fetch ?? fetch
  try {
    const response = await doFetch(safe, {
      signal: deps.signal ?? AbortSignal.timeout(8_000),
      redirect: 'follow',
      headers: { 'user-agent': 'ravi-research/1.0 (narrative reference lookup)' },
    })
    if (!response.ok) return ''
    const html = (await response.text()).slice(0, MAX_PAGE)
    return pageText(html, deps.limit ?? DEFAULT_LIMIT)
  } catch {
    return ''
  }
}

/**
 * One lookup: search, read the best hit, keep the readable part. `undefined`
 * means the world had no answer — which is a normal outcome, not an error.
 */
export async function lookUp(query: string, deps: ResearchDeps = {}): Promise<ResearchNote | undefined> {
  const clean = cleanQuery(query)
  if (!clean) return undefined
  const { hits } = await searchWith(clean, deps)
  if (!hits.length) return undefined

  const top = hits[0]!
  const text = await readPage(top.url, deps)
  const answer = text || top.snippet
  if (!answer.trim()) return undefined

  return {
    query: clean,
    answer: answer.slice(0, deps.limit ?? DEFAULT_LIMIT),
    sources: hits.slice(0, 2).map((hit) => hit.url),
    at: (deps.now ?? Date.now)(),
  }
}

/** Keep a session's desk small: the prompt pays for every word in it. */
export const DOSSIER_LIMIT = 6

export function addNote(
  dossier: ResearchNote[] | undefined,
  note: ResearchNote | undefined,
): ResearchNote[] | undefined {
  if (!note) return dossier
  const kept = (dossier ?? []).filter((entry) => entry.query !== note.query)
  return [...kept, note].slice(-DOSSIER_LIMIT)
}

/**
 * The prompt view. Deliberately labelled reference: a narrator reading this must
 * not treat it as permission to change the world, and must not let the character
 * speak from it without having learned it in play.
 */
export function dossierDigest(dossier: ResearchNote[] | undefined): string {
  if (!dossier?.length) return ''
  const lines = dossier.map(
    (note, index) => `${index + 1}. [${note.query}] ${note.answer.replace(/\s+/g, ' ').slice(0, 700)}`,
  )
  return `RESEARCH DESK (reference only — real-world facts, already looked up)
${lines.join('\n')}
- use it for physical detail: what a tool's parts are called, how a wound behaves,
  what a thing smells or weighs like. Never quote it as narration and never let a
  character know it without earning it in the scene.
- if it contradicts the LEDGER, the LEDGER wins.`
}
