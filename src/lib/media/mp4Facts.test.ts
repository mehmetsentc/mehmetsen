import { describe, expect, it } from 'vitest'
import { mp4FactsFrom } from './mp4Facts'

const enc = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0))
const box = (type: string, body: string) => { const n = body.length + 8; return String.fromCharCode(n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255) + type + body }
const ftyp = box('ftyp', 'isom0000')

describe('mp4 dosya bilgisi', () => {
  it('görüntü ve ses biçimini moov kaydından okur', () => {
    expect(mp4FactsFrom(enc(ftyp + box('moov', 'xxavc1yymp4azz')))).toEqual({ video: 'H.264', audio: 'AAC' })
  })
  it('sesi olmayan dosyada ses null gelir', () => {
    expect(mp4FactsFrom(enc(ftyp + box('moov', 'xxhvc1')))).toEqual({ video: 'H.265', audio: null })
  })
  it('moov yarım okunduysa «ses yok» demez', () => {
    expect(mp4FactsFrom(enc((ftyp + box('moov', 'xxavc1' + 'y'.repeat(50))).slice(0, 40)))).toBeNull()
  })
  it('moov dışındaki rastgele bayt biçim sayılmaz; mp4 olmayan dosya okunmaz', () => {
    expect(mp4FactsFrom(enc(ftyp + box('mdat', 'hvc1') + box('moov', 'avc1')))).toEqual({ video: 'H.264', audio: null })
    expect(mp4FactsFrom(enc('<html>moov avc1</html>'))).toBeNull()
  })
})
