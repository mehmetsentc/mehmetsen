import { describe, expect, it } from 'vitest'
import { backgroundPrompt, charactersInScene, characterSheetPrompt, parseCharacterPatch } from './characterModel'
import { parsePlan } from '@/lib/story/storyProject'

describe('characterModel', () => {
  it('tarif zorunlu ve kısa tarif reddedilir', () => {
    expect(parseCharacterPatch({ name: 'Tonton', description: 'kısa' }).ok).toBe(false)
    const ok = parseCharacterPatch({ name: ' Tonton ', description: 'Güneş gözlüklü, altın zincirli hamam böceği', style: 'anime', role: 'sunucu', voice: { name: 'tr-TR-Chirp3-HD-Charon', rate: 2 } })
    expect(ok.ok && ok.value).toMatchObject({ name: 'Tonton', style: 'anime', role: 'sunucu', voice: { name: 'tr-TR-Chirp3-HD-Charon', rate: 1.4 } })
  })
  it('çizim istemi: tek karakter, düz zemin, yazısız', () => {
    const p = characterSheetPrompt({ name: 'Tonton', description: 'hamam böceği', style: '3d-animasyon', role: 'hikaye' })
    expect(p).toMatch(/ONE original character/)
    expect(p).toMatch(/Plain light-grey/)
    expect(p).toMatch(/no text/)
  })
  it('sahnedeki karakterler: konuşan + tarifte adı geçen', () => {
    const list = [{ id: 'a', name: 'Tonton' }, { id: 'b', name: 'Şirin' }, { id: 'c', name: 'Bilge' }]
    expect(charactersInScene(list, 'kitchen at night. Characters: ŞİRİN', 'a').map((x) => x.id)).toEqual(['a', 'b'])
  })
  it('plan: speaker adı karakter id olur', () => {
    const raw = JSON.stringify({ title: 'T', caption: 'C', scenes: [{ text: 'Merhaba millet!', speaker: 'tonton', prompt: 'kitchen' }, { text: 'Bir gün…', speaker: null, prompt: 'street' }] })
    const plan = parsePlan(raw, { script: '', topic: 'x', assets: [] }, (() => { let i = 0; return () => `s${++i}aaa` })(), [{ id: 'ch0123456789abcdef', name: 'Tonton' }])
    expect(plan.scenes[0]!.speaker).toBe('ch0123456789abcdef')
    expect(plan.scenes[1]!.speaker).toBeUndefined()
  })
  it('ilk adla eşleşme (sahne ve konuşan)', () => {
    const list = [{ id: 'a', name: 'Deneme Böcek' }, { id: 'b', name: 'Ali' }]
    expect(charactersInScene(list, 'Park at noon. Characters: Deneme', null).map((c) => c.id)).toEqual(['a'])
    expect(charactersInScene(list, 'a quiet denemeler street', null).map((c) => c.id)).toEqual([])
    expect(charactersInScene(list, 'Ali and kids', null).map((c) => c.id)).toEqual(['b'])
    const raw = JSON.stringify({ title: 't', caption: 'c', scenes: [{ speaker: 'Deneme', text: 'Merhaba çocuklar!', highlights: [], prompt: 'park' }, { speaker: null, text: 'Anlatıcı cümlesi burada.', highlights: [], prompt: 'park' }] })
    let i = 0
    const plan = parsePlan(raw, { script: '', topic: 'x', assets: [] }, () => `s${i++}`, [{ id: 'ch0123456789abcdef', name: 'Deneme Böcek' }])
    expect(plan.scenes[0]!.speaker).toBe('ch0123456789abcdef')
    expect(plan.scenes[1]!.speaker).toBeUndefined()
  })
  it('arka plan tarifinden karakter adları ve Characters eki çıkar', () => {
    expect(backgroundPrompt('Close up on Deneme Böcek near a tree in a park. Characters: Deneme Böcek', ['Deneme Böcek'])).toBe('Close up on the place near a tree in a park')
    expect(backgroundPrompt('Deneme waves at kids', ['Deneme Böcek'])).toBe('the place waves at kids')
    expect(backgroundPrompt('Characters: Ali', ['Ali'])).toBe('an empty scene')
  })
})
