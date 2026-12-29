// Post-build check: DOMPurify in the output must not be older than the patched version.
// If Monaco changes its internal paths, the replacement in vite.config.ts silently stops working; this check catches that.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const MIN = [3, 5, 0]
const dir = process.argv[2] ?? 'dist'
const files = readdirSync(dir, { recursive: true }).map(String).filter(f => /\.m?js$/.test(f))
if (!files.length) fail(`No JS files in ${dir}`)
const found = []
for (const f of files) {
  const code = readFileSync(join(dir, f), 'utf8')
  if (!code.includes('ALLOW_SELF_CLOSE_IN_ATTR')) continue // A DOMPurify option name, which survives minification
  const versions = [...code.matchAll(/\.version\s*=\s*[`'"](\d+)\.(\d+)\.(\d+)[`'"]\s*[,;]\s*[\w$]+\.removed\b/g)].map(m => m.slice(1, 4).map(Number))
  if (!versions.length) fail(`${f} contains DOMPurify, but its version could not be determined; check it by hand`)
  for (const v of versions) {
    if ((v[0] - MIN[0] || v[1] - MIN[1] || v[2] - MIN[2]) < 0) fail(`${f} contains vulnerable DOMPurify ${v.join('.')}; >= ${MIN.join('.')} is required. Check patchedDompurify in vite.config.ts`)
    found.push(v.join('.'))
  }
}
console.log(found.length ? `DOMPurify check passed: ${found.join(', ')}` : 'DOMPurify check passed: the output does not contain DOMPurify')

function fail(msg) {
  console.error('DOMPurify check failed: ' + msg)
  process.exit(1)
}
