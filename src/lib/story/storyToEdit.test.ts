import { describe, expect, it } from 'vitest'
import { parseEdit, type EditProject } from '@/lib/edit/editProject'
import { EMPTY_RENDER, type StoryProject, type StoryScene } from './storyProject'
import { storyEditId, storyToEdit } from './storyToEdit'

const scene = (id: string, text: string, visual: StoryScene['visual'], more: Partial<StoryScene> = {}): StoryScene => ({ id, text, highlights: [], label: null, visual, keepAudio: false, reason: null, need: null, headline: null, sub: null, ...more })
const img = (id: string) => ({ id, kind: 'image' as const, source: 'news' as const, ref: `https://x.test/${id}.jpg`, previewUrl: `https://x.test/${id}.jpg`, name: id, durationMs: null, description: null, describeError: null, addedAt: 1 })
const project = (over: Partial<StoryProject> = {}): StoryProject => ({
  id: 'st0000000000000001', format: 'vertical', targetMin: 1, title: 'Deneme', topic: '', script: '', caption: '', style: 'haber', seriesLabel: 'NaHaber',
  rights: { kind: 'owned', sourceName: null, note: null }, music: 'sakin', assets: [img('aaa1'), { ...img('vvv1'), kind: 'video', source: 'library', ref: 'lib1', durationMs: 2500 }],
  scenes: [
    scene('s001', 'İlk sahnenin okunan metni burada.', { kind: 'asset', assetId: 'aaa1', offsetMs: 0 }, { headline: 'Yol açıldı' }),
    scene('s002', 'İkinci sahnede kısa bir video var ve metin oldukça uzundur.', { kind: 'asset', assetId: 'vvv1', offsetMs: 1000 }, { keepAudio: true }),
    scene('s003', 'Son sahne metin kartıdır.', { kind: 'card' }),
  ],
  plannedAt: 5, render: EMPTY_RENDER, createdBy: 'u', createdAt: 1, updatedAt: 1, ...over,
})
const videos = new Map([['lib1', 'https://x.test/v.mp4']])

describe('hikâyeden Kurgu projesi', () => {
  const r = storyToEdit(project(), videos, 9)
  if (!r.ok) throw new Error(r.message)
  const v = r.value
  it('sahne sırası, metin, başlık ve müzik korunur', () => {
    expect(v.clips).toHaveLength(3)
    expect(v.texts.filter((t) => t.style === 'altyazi').map((t) => t.text)).toEqual(project().scenes.map((s) => s.text))
    expect(v.texts.find((t) => t.style === 'baslik')?.text).toBe('Yol açıldı')
    expect(v.audio).toMatchObject([{ kind: 'music', music: 'sakin' }])
    expect(v.clips.map((c) => c.mute)).toEqual([true, false, true])
  })
  it('video klip dosyanın süresini aşmaz, başlangıç saniyesi korunur', () => {
    expect(v.clips[1]!.inMs).toBe(1000)
    expect(v.clips[1]!.outMs).toBeLessThanOrEqual(2500)
  })
  it('sonuç Kurgu\'nun kendi denetiminden geçer', () => {
    const base = { title: 'x', caption: '', aspect: '9:16', closing: true, assets: v.assets, clips: [], texts: [], audio: [] } as unknown as EditProject
    expect(parseEdit({ clips: v.clips, texts: v.texts, audio: v.audio }, base)).toMatchObject({ ok: true })
  })
  it('hiç görüntü yoksa boş proje açılmaz', () => {
    expect(storyToEdit(project({ scenes: [scene('s001', 'Metin.', { kind: 'card' })] }), videos, 9)).toMatchObject({ ok: false })
  })
  it('aynı sürüm aynı projeyi, değişen sürüm yeni projeyi açar', () => {
    const p = project()
    expect(storyEditId(p, 'u')).toMatch(/^ep[a-f0-9]{16}$/)
    expect(storyEditId(p, 'u')).toBe(storyEditId(project(), 'u'))
    expect(storyEditId({ ...p, edit: { rev: 2, by: null, seq: 0 } }, 'u')).not.toBe(storyEditId(p, 'u'))
  })
})
