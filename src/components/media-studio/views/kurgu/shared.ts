/** KURGU — editör mantığı (admin/video/KurguEditor) ile yeni görünümün ortak türleri ve sabitleri. */
import type { CSSProperties } from 'react'
import { timeline, type Aspect, type EditProject, type FilterPreset, type TextItem, type VideoClip } from '@/lib/edit/editProject'

export type Draft = Pick<EditProject, 'title' | 'caption' | 'aspect' | 'clips' | 'texts' | 'audio' | 'closing'>
export type Sel = { kind: 'clip' | 'text' | 'audio'; id: string } | null
export type TL = ReturnType<typeof timeline>
export type NewsHit = { newsId: string; title: string; imageUrl: string | null; hasVideo: boolean }
export type ClonePending = { jobId: string; text: string; startMs: number; status: string; progress: number; message: string | null; error: string | null; fix: string | null }
export type ShareAccount = { accountId: string; platform: 'facebook' | 'instagram' | 'threads' | 'youtube'; displayName: string; username: string | null; selectable: boolean; reason: string | null }
export type ShareRow = { accountId: string; label: string; state: 'sending' | 'ok' | 'failed' | 'uncertain'; text: string }

export const RATIO: Record<Exclude<Aspect, 'original'>, number> = { '9:16': 9 / 16, '16:9': 16 / 9, '1:1': 1, '4:5': 4 / 5, '4:3': 4 / 3 }
export const CSS_FILTER: Record<FilterPreset, string> = {
  none: '',
  canli: 'saturate(1.35) contrast(1.08)',
  sicak: 'sepia(0.25) saturate(1.2)',
  soguk: 'hue-rotate(-12deg) saturate(0.9) brightness(1.03)',
  siyahbeyaz: 'grayscale(1)',
  sinema: 'contrast(1.15) saturate(0.85) brightness(0.95)',
  solgun: 'saturate(0.6) brightness(1.06) contrast(0.9)',
}

export const fmt = (ms: number) => {
  const s = Math.max(0, ms) / 1000
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

/** klibin efektini koyar ya da kaldırır (alan boş kalmaz) */
export function withEffect(c: VideoClip, id: string | null): VideoClip {
  if (id) return { ...c, effect: id }
  const { effect: _drop, ...rest } = c
  void _drop
  return rest
}

export function textLook(x: Pick<TextItem, 'style' | 'color'>): CSSProperties {
  switch (x.style) {
    case 'baslik':
      return { color: x.color, fontWeight: 900, textShadow: '0 3px 12px rgba(0,0,0,.8)' }
    case 'altbant':
      return { color: x.color, fontWeight: 800, background: '#D90F1C', padding: '0.25em 0.6em', borderRadius: 6 }
    case 'etiket':
      return { color: '#111', fontWeight: 800, background: '#FFD400', padding: '0.2em 0.55em', borderRadius: 6 }
    case 'sade':
      return { color: x.color, fontWeight: 600, textShadow: '0 2px 6px rgba(0,0,0,.6)' }
    default:
      return { color: x.color, fontWeight: 700, background: 'rgba(0,0,0,.62)', padding: '0.2em 0.5em', borderRadius: 8 }
  }
}
