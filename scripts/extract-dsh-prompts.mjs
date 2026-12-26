#!/usr/bin/env node
/**
 * Pull the DeepSeek Harness system-prompt sources that راوی's narrator prompt is
 * derived from into `docs/dsh-prompts/`, with a manifest of exact revisions.
 *
 * Why vendor instead of linking: the narrator prompt is editorial and stable,
 * while dsh is in developer preview and its prompt sections move. Keeping a
 * pinned copy makes "what did we base this on?" answerable a year from now.
 *
 * Usage:
 *   node scripts/extract-dsh-prompts.mjs [--ref master] [--repo deepseek-ai/deepseek-harness]
 *
 * The sandbox only needs outbound HTTPS to api.github.com.
 */

import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const OUT = join(ROOT, 'docs', 'dsh-prompts')

const args = process.argv.slice(2)
const argValue = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback
}

const REF = argValue('--ref', 'master')
const REPO = argValue('--repo', 'deepseek-ai/deepseek-harness')

/** source path in dsh → file name in docs/dsh-prompts */
const SOURCES = [
  // System prompt: model-facing text and the machinery that assembles it.
  ['snapshots/session/agent-instructions/system-prompt.expected.md', 'rendered-system-prompt.md'],
  ['docs/subsystems/system-prompt.md', 'system-prompt-architecture.md'],
  ['packages/core/system-prompt/README.md', 'system-prompt-package.md'],
  ['packages/context/agent-instructions/README.md', 'agent-instructions.md'],
  // MCP: the subsystem, the two shipped guides, and a real session whose prompt
  // and tool schemas contain live MCP tools.
  ['docs/subsystems/mcp.md', 'mcp-subsystem.md'],
  ['docs/user/guide/mcp-memory.md', 'mcp-memory-guide.md'],
  ['docs/user/guide/computer-use-mcp.md', 'mcp-computer-use-guide.md'],
  ['snapshots/session/browser-use-playwright-mcp/system-prompt.expected.md', 'mcp-rendered-system-prompt.md'],
  ['snapshots/session/browser-use-playwright-mcp/tool-schemas.expected.json', 'mcp-tool-schemas.json'],
  ['snapshots/session/browser-use-playwright-mcp/cordis.yml', 'mcp-cordis-config.yml'],
]

async function fetchText(path) {
  const url = `https://api.github.com/repos/${REPO}/contents/${path}?ref=${REF}`
  const response = await fetch(url, {
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'ravi-prompt-extractor',
      ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
    },
  })
  if (!response.ok) {
    throw new Error(`${path}: HTTP ${response.status}`)
  }
  const payload = await response.json()
  if (!payload.content) throw new Error(`${path}: no content in response`)
  return Buffer.from(payload.content, 'base64').toString('utf8')
}

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex')

const entries = []
await mkdir(OUT, { recursive: true })

for (const [source, target] of SOURCES) {
  try {
    const text = await fetchText(source)
    const banner = `<!-- Vendored from ${REPO}/${source} @ ${REF}. Do not edit by hand. -->\n\n`
    await writeFile(join(OUT, target), banner + text, 'utf8')
    entries.push({ source, target, bytes: Buffer.byteLength(text), sha256: sha256(text) })
    console.log(`✓ ${source} → docs/dsh-prompts/${target} (${text.length} bytes)`)
  } catch (error) {
    console.error(`✗ ${error.message}`)
    if (/certificate|SELF_SIGNED|UNABLE_TO_VERIFY/i.test(String(error.cause?.message ?? ''))) {
      console.error(
        '  hint: TLS is intercepted here. Re-run with NODE_EXTRA_CA_CERTS=/path/to/ca.crt',
      )
    }
    process.exitCode = 1
  }
}

await writeFile(
  join(OUT, 'MANIFEST.json'),
  `${JSON.stringify(
    {
      note: 'System-prompt and MCP material vendored from DeepSeek Harness for راوی prompt derivation.',
      repository: REPO,
      ref: REF,
      extractedAt: new Date().toISOString(),
      files: entries,
    },
    null,
    2,
  )}\n`,
  'utf8',
)

console.log(`\nmanifest: docs/dsh-prompts/MANIFEST.json (${entries.length} files)`)
