import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('next/navigation', () => ({ usePathname: () => '/admin' }))
import { askConfirm, splitConfirmText } from './confirm'

const files = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) && !/\.test\./.test(n) ? [p] : [] })

describe('ortak onay penceresi', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('kabuk yokken onay atlanmaz: tarayıcıya sorulur, yanıt aynen döner', async () => {
    const ask = vi.fn(() => false)
    vi.stubGlobal('window', { confirm: ask })
    expect(await askConfirm('Silinsin mi?')).toBe(false)
    expect(ask).toHaveBeenCalledWith('Silinsin mi?')
  })
  it('ilk satır başlık olur', () => {
    expect(splitConfirmText('Yayın onayı\n\nHaber: X\nHedef: Y')).toEqual({ title: 'Yayın onayı', body: 'Haber: X\nHedef: Y' })
    expect(splitConfirmText('Silinsin mi?')).toEqual({ title: 'Silinsin mi?', body: '' })
  })
  it('yönetimde tarayıcı onay penceresi kalmadı ve her onay beklenir', () => {
    const bad: string[] = []
    for (const f of ['src/app/admin', 'src/components/admin', 'src/components/media-studio'].flatMap(files)) {
      if (f.endsWith(path.join('ui', 'confirm.tsx'))) continue
      readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
        if (/(^|[^.\w])confirm\(|window\.confirm\(/.test(l)) bad.push(`${f}:${i + 1}`)
        // beklenmeyen söz (Promise) hep doğru sayılır → onay atlanırdı
        if (/askConfirm\(/.test(l) && !/await askConfirm\(|return askConfirm\(|=> askConfirm\(|askConfirm\(.*\)\.then\(/.test(l)) bad.push(`${f}:${i + 1} beklenmiyor`)
      })
    }
    expect(bad).toEqual([])
  })
})
