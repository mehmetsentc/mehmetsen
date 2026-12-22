import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { expect, it, vi } from 'vitest'
import { audioFromData } from './playAudioData'

it('data: sesi CSP’nin izin verdiği blob: adresiyle çalınır', async () => {
  let url = ''
  vi.stubGlobal('Audio', class { constructor(u: string) { url = u } })
  audioFromData(`data:audio/wav;base64,${Buffer.from('RIFFdeneme').toString('base64')}`)
  expect(url).toMatch(/^blob:/)
  expect(await (await fetch(url)).text()).toBe('RIFFdeneme')
  vi.unstubAllGlobals()
})
it('hiçbir ekran sunucudan gelen data: sesini doğrudan çalmaz', () => {
  const files = execSync("grep -rlE 'new Audio\\(' src/components", { encoding: 'utf8' }).trim().split('\n')
  for (const f of files) expect(readFileSync(f, 'utf8'), f).not.toMatch(/new Audio\([\w.]*\.audio\)/)
})
