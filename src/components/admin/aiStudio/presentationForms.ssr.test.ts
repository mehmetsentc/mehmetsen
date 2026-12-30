import { describe, expect, it, vi } from 'vitest'
import * as React from 'react'
import { createElement } from 'react'
;(globalThis as unknown as { React: typeof React }).React = React
import { renderToString } from 'react-dom/server'

vi.mock('@/lib/firebase/auth', () => ({ auth: { currentUser: null } }))
import { SkecForm, SunumForm } from './PresentationForms'
import { SKEC_CAST_PRESETS } from '@/lib/aiStudio/presentation'

const post = async () => null
const strip = (h: string) => h.replace(/<!-- -->/g, '')

describe('AI Stüdyo · spikerli haber ve çizgi skeç formları (ilk çizim)', () => {
  it('Spikerli haber: haber arama, spiker galerisi, ses, plan ve üret düğmeleri', () => {
    const html = strip(renderToString(createElement(SunumForm, {
      busy: null, configured: true, free: null, post, voices: [{ id: 'vc0123456789abcdef', name: 'Mehmet', gender: 'erkek' }],
      avatars: [{ id: 'selin', name: 'Selin', look: 'Ana haber spikeri', url: '/ai-studio/sunucu-1.jpg' }], characters: [],
    })))
    for (const t of ['Haber ara', 'Spiker', 'Selin', 'Mehmet (klon)', 'Sunum planını çıkar', 'Spikerli haber videosunu üret', 'takip edin']) expect(html).toContain(t)
  })
  it('Çizgi skeç: karakter kütüphanesi, yeni karakter, başlık kutusu, replik ve üret düğmeleri', () => {
    const html = strip(renderToString(createElement(SkecForm, {
      busy: null, configured: true, free: null, post, voices: [], reload: () => {}, cast: SKEC_CAST_PRESETS.map((c) => ({ ...c, preset: true })),
    })))
    for (const t of ['Skeç fikri', 'Tosun', 'Fıstık', 'Rüştü Dede', 'Yeni karakter', 'Üstte başlık kutusu', 'Replikleri yaz', 'Skeçi üret']) expect(html).toContain(t)
  })
})
