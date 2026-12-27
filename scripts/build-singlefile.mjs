#!/usr/bin/env node
/**
 * Build `dist/ravi-standalone.html` — the whole app in one file.
 *
 * The regular `npm run build` output needs a web server for its `/assets/*`
 * requests. This variant inlines the CSS and the module bundle so the interface
 * can be opened from disk (or attached to a review comment) and still run. The
 * narrator falls back to the offline engine there, because `/api/*` does not
 * exist without the dev server — which is the honest behaviour, not a bug.
 */

import { readFile, writeFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'

const DIST = new URL('../dist/', import.meta.url)
const html = await readFile(new URL('index.html', DIST), 'utf8')

const assets = await readdir(new URL('assets/', DIST))
const jsFile = assets.find((name) => name.endsWith('.js') && name.startsWith('index-'))
const cssFile = assets.find((name) => name.endsWith('.css') && name.startsWith('index-'))
if (!jsFile) throw new Error('no index-*.js in dist/assets — run `npm run build` first')

const js = await readFile(join(DIST.pathname, 'assets', jsFile), 'utf8')
let css = cssFile ? await readFile(join(DIST.pathname, 'assets', cssFile), 'utf8') : ''

// Fonts, inlined.
//
// The stylesheet asks for `/fonts/Vazirmatn-*.woff2`, which is right for the dev
// server and wrong for a file that claims to be the whole game: opened from disk
// those requests resolve to `file:///fonts/…` and quietly fall back to whatever
// the system has, so the Persian text loses its typeface and nobody notices. The
// three faces are ~150 kB together; base64 makes the file ~50% bigger and truly
// self-contained.
const PUBLIC_FONTS = new URL('../public/fonts/', import.meta.url)
for (const name of await readdir(PUBLIC_FONTS)) {
  if (!name.endsWith('.woff2')) continue
  const bytes = await readFile(new URL(name, PUBLIC_FONTS))
  css = css.replaceAll(`url(/fonts/${name})`, `url(data:font/woff2;base64,${bytes.toString('base64')})`)
}
if (/url\(\/fonts\//.test(css)) {
  throw new Error('a font is still referenced by path — the single file would fall back silently')
}

// An inline module script ends at the first `</script`, even inside a string.
const safeJs = js.replaceAll('</script', '<\\/script')

let out = html
  .replace(/\s*<script[^>]*src="[^"]*"[^>]*><\/script>/g, '')
  .replace(/\s*<link[^>]*rel="stylesheet"[^>]*>/g, '')

// NOTE: a *function* replacer, not a string.
//
// A string replacement interprets `$&`, `$'` and friends. Minified React contains
// `$&` (a variable called `$` inside a bitwise expression), so passing the bundle
// as a replacement string silently injected `</body>` into the middle of the code
// — five times — and the single file died on `Unexpected token '<'` while the dev
// server was perfectly fine. The function form treats the text literally.
out = out.replace('</head>', () => `  <style>\n${css}\n  </style>\n  </head>`)
out = out.replace('</body>', () => `  <script type="module">\n${safeJs}\n  </script>\n  </body>`)
out = out.replace(
  '<title>',
  '<!-- Single-file build of راوی. Open directly; the narrator runs offline here. -->\n    <title>',
)

// Post-condition: the only `</body>` in the file must be the real one at the end.
if (out.indexOf('</body>') !== out.lastIndexOf('</body>')) {
  throw new Error('the bundle contains a stray </body> — refusing to write a broken single file')
}

const target = new URL('ravi-standalone.html', DIST)
await writeFile(target, out, 'utf8')
console.log(`✓ ${target.pathname} (${(Buffer.byteLength(out) / 1024).toFixed(0)} kB)`)
