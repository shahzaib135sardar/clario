import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Vercel runs api/ as native ES modules (package.json has "type": "module"), and Node
// refuses relative imports without a file extension. Locally it works and in production
// every route fails with ERR_MODULE_NOT_FOUND, so this test keeps the extensions in.

const ROOT = join(__dirname, '..', '..', '..')
const RELATIVE_IMPORT = /(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]*)['"]/g

function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    if (name === '__tests__' || name === 'node_modules') continue
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full))
    else if (name.endsWith('.ts') && !name.endsWith('.test.ts')) out.push(full)
  }
  return out
}

describe('server-side relative imports', () => {
  it('all end in .js (or .json)', () => {
    const missing: string[] = []
    for (const folder of ['api', 'shared']) {
      for (const file of sourceFiles(join(ROOT, folder))) {
        const text = readFileSync(file, 'utf8')
        for (const match of text.matchAll(RELATIVE_IMPORT)) {
          if (!/\.(js|json)$/.test(match[1])) missing.push(`${file.slice(ROOT.length + 1)}: ${match[1]}`)
        }
      }
    }
    expect(missing).toEqual([])
  })
})
