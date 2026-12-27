'use client'

/**
 * ELLE YAZILAN METNİN KAYNAĞI (26 Ara 2026): haber metni yalnız «AI yazsın» yanıtıyla geliyordu; editör metni kendisi
 * yazınca profil belirlenmiyor, olgu denetimi çalışmıyordu. Metin yazılınca haber bir kez okunur (ücretli çağrı yok).
 */
import { useEffect, useMemo, useState } from 'react'
import type { VoiceSource } from '@/lib/reels/voiceEditor/quality'
import { reelsCall } from './reelsApi'

export type SourceState = 'idle' | 'loading' | 'ready' | 'failed'

const store = new Map<string, Promise<VoiceSource | null>>()
export const resetNewsSources = () => store.clear()

export function loadNewsSource(newsId: string): Promise<VoiceSource | null> {
  const known = store.get(newsId)
  if (known) return known
  const p = reelsCall<{ source: VoiceSource }>('GET', `/api/admin/social/reels/voice-source?newsId=${encodeURIComponent(newsId)}`).then((r) => {
    if (r.ok && r.data?.source) return r.data.source
    store.delete(newsId)
    return null
  })
  store.set(newsId, p)
  return p
}

/** Editörün «Ek bilgi»si de bilinen bilgidir; uydurma sayılmaz. */
export function withNotes(source: VoiceSource | null, notes?: string): VoiceSource | null {
  if (!source || !notes?.trim()) return source
  return { ...source, facts: [source.facts, `[Editörün eki] ${notes.trim()}`].filter(Boolean).join('\n') }
}

/** Kaynak gelmeden metin kullanılmaz; kaynak alınamazsa iş durmaz, panel denetlenmediğini söyler. */
const CHECKING = 'Metin haberle denetleniyor. Birkaç saniye sonra yeniden deneyin.'
export const sourceGate = (s: SourceState): string | null => (s === 'loading' ? CHECKING : null)

export type FactCheck = { text: string; source: VoiceSource | null; problem: string | null }
/** Denetim sonucu yalnız denetlenen metin ve kaynak için geçerlidir; yeni sonuç gelene kadar metin kullanılmaz. */
export function gateBlock(found: FactCheck, text: string, source: VoiceSource | null, accepted: string | null): string | null {
  if (!source || !text.trim()) return null
  if (found.text !== text || found.source !== source) return CHECKING
  return found.problem && accepted !== found.problem ? `${found.problem} Metni düzeltin ya da haberden denetlediğinizi işaretleyin.` : null
}

/** `needed`: ekranda metin var ve kaynağı AI yanıtıyla gelmemiş. */
export function useNewsSource(newsId: string | null, needed: boolean, notes?: string): { source: VoiceSource | null; state: SourceState } {
  const [got, setGot] = useState<{ newsId: string; source: VoiceSource | null } | null>(null)
  useEffect(() => {
    if (!needed || !newsId) return
    let live = true
    void loadNewsSource(newsId).then((source) => live && setGot({ newsId, source }))
    return () => {
      live = false
    }
  }, [newsId, needed])
  const mine = needed && got?.newsId === newsId ? got : null
  const raw = mine?.source ?? null
  const source = useMemo(() => withNotes(raw, notes), [raw, notes])
  return { source, state: !needed || !newsId ? 'idle' : !mine ? 'loading' : raw ? 'ready' : 'failed' }
}
