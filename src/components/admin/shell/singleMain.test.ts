import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..', '..', '..', '..')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? walk(p) : /\.tsx$/.test(n) ? [p] : []
  })

describe('tek kabuk', () => {
  it('<main> yalnız AdminShell içindedir; ekranlar ikinci bir ana bölge açmaz', () => {
    const files = ['src/app/admin', 'src/components/admin', 'src/components/media-studio', 'src/components/social'].flatMap((d) => walk(join(root, d)))
    const withMain = files.filter((f) => /<main[\s>]/.test(readFileSync(f, 'utf8'))).map((f) => f.slice(root.length + 1))
    expect(withMain).toEqual(['src/components/admin/shell/AdminShell.tsx'])
  })
})
