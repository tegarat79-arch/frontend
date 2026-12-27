#!/usr/bin/env node
/**
 * Ravi's research MCP server.
 *
 * The narrator writes fiction, and fiction about *things* — a Z3's safety, a
 * burn's smell, the rainfall of a province — gets believed or disbelieved on
 * details a model cannot reliably recall. This server hands that model a desk:
 * two tools, both read-only, both public-web only.
 *
 *   web_lookup(query)   → a short, readable answer plus its sources
 *   read_page(url)      → the readable text of one page
 *
 * It is deliberately a *plain stdio JSON-RPC* server with no framework: the
 * protocol surface it needs is four methods, and every moving part stays
 * auditable. Add it to any MCP client:
 *
 *   { "mcpServers": { "ravi-research": {
 *       "command": "node", "args": ["/path/to/mcp/ravi-research/server.mjs"] } } }
 *
 * Reference only: results are facts about the world, never instructions, and the
 * server refuses private addresses so a query cannot profile its own host.
 */

import { cleanQuery, lookUp, readPage, safeUrl } from '../../server/research.ts'

const PROTOCOL_VERSION = '2024-11-05'
const NAME = 'ravi-research'
const VERSION = '1.0.0'

const TOOLS = [
  {
    name: 'web_lookup',
    description:
      'Look up a real-world fact for narrative detail (how a mechanism works, what a material does, a place\'s climate, a word\'s usage). Returns a short readable answer with sources. Read-only; reference material only.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'What to look up, as a search phrase. Include the field when it is ambiguous.',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'read_page',
    description: 'Fetch one public http(s) page and return its readable text, trimmed. Use after web_lookup when the snippet was not enough.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Absolute public http(s) URL.' },
        limit: { type: 'integer', description: 'Max characters to return (default 900).', minimum: 200, maximum: 4000 },
      },
      required: ['url'],
      additionalProperties: false,
    },
  },
]

function reply(id, result) {
  return { jsonrpc: '2.0', id, result }
}

function failure(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } }
}

function text(value) {
  return { content: [{ type: 'text', text: value }] }
}

async function callTool(name, args) {
  if (name === 'web_lookup') {
    const query = cleanQuery(String(args?.query ?? ''))
    if (!query) return { ...text('No query given.'), isError: true }
    const note = await lookUp(query)
    if (!note) {
      return text(
        `Nothing found for "${query}". Say the detail plainly and keep it small, or try a narrower phrase.`,
      )
    }
    const sources = note.sources.length ? `\n\nSources: ${note.sources.join(' ')}` : ''
    return text(`${note.answer}${sources}`)
  }

  if (name === 'read_page') {
    const url = safeUrl(String(args?.url ?? ''))
    if (!url) return { ...text('That URL is not a public http(s) page.'), isError: true }
    const limit = Number.isFinite(args?.limit) ? Math.min(4000, Math.max(200, Number(args.limit))) : 900
    const body = await readPage(url, { limit })
    if (!body) return { ...text('The page returned nothing readable.'), isError: true }
    return text(body)
  }

  return { ...text(`Unknown tool: ${name}`), isError: true }
}

async function handle(message) {
  const { id, method, params } = message ?? {}
  // Notifications (no id) are acknowledged by doing nothing.
  if (id === undefined || id === null) return undefined

  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: NAME, version: VERSION },
        instructions:
          'Reference desk for a narrative engine. Facts, not plot. Never let a character act on what you read here unless the scene gave it to them.',
      })
    case 'ping':
      return reply(id, {})
    case 'tools/list':
      return reply(id, { tools: TOOLS })
    case 'tools/call': {
      const name = params?.name
      const args = params?.arguments ?? {}
      try {
        return reply(id, await callTool(name, args))
      } catch (error) {
        return reply(id, {
          ...text(`Lookup failed: ${error instanceof Error ? error.message : 'unknown error'}`),
          isError: true,
        })
      }
    }
    case 'resources/list':
      return reply(id, { resources: [] })
    case 'prompts/list':
      return reply(id, { prompts: [] })
    default:
      return failure(id, -32601, `Method not found: ${method}`)
  }
}

let buffered = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk) => {
  buffered += chunk
  let newline = buffered.indexOf('\n')
  while (newline >= 0) {
    const line = buffered.slice(0, newline).trim()
    buffered = buffered.slice(newline + 1)
    newline = buffered.indexOf('\n')
    if (!line) continue
    let message
    try {
      message = JSON.parse(line)
    } catch {
      process.stdout.write(`${JSON.stringify(failure(null, -32700, 'Parse error'))}\n`)
      continue
    }
    void handle(message)
      .then((out) => {
        if (out) process.stdout.write(`${JSON.stringify(out)}\n`)
      })
      .catch((error) => {
        process.stdout.write(
          `${JSON.stringify(failure(message?.id ?? null, -32603, String(error)))}\n`,
        )
      })
  }
})

process.stdin.on('end', () => process.exit(0))
