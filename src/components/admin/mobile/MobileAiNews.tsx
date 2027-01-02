'use client'

/**
 * AI ile manuel haber (telefon): notlar → düzenlenebilir taslak → onaya gider. Hiçbir şey otomatik yayımlanmaz.
 * AI hatasında yazılan notlar ve alanlar yerinde kalır; kullanıcı elle sürdürür.
 */
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, Sparkles } from 'lucide-react'
import { auth } from '@/lib/firebase/auth'
import { parseApiResponse } from '@/lib/parseApiResponse'
import { cn } from '@/lib/utils'
import { emptyDraft, readDraft, writeDraft } from './editorDraft'
import { MobilePlacePick, type Place } from './MobilePlacePick'
import { M_BAR, M_CARD, M_PRIMARY, M_SECONDARY, MInfo } from './mobileUi'

type Busy = null | 'create' | 'rewrite' | 'kisalt' | 'sade' | 'headline'
type Ai = { categoryId?: string; suggestedCitySlug?: string | null; socialCaption?: string; socialStorySummary?: string; title?: string; spot?: string; summary?: string; content?: string; headlines?: string[]; error?: string }
const FIELD = 'mt-1.5 w-full rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 py-3 text-[16px] leading-relaxed outline-none focus:ring-2 focus:ring-[rgb(var(--color-brand))]/30'
/** AI gövdesi ara başlık işaretiyle gelir; telefon editörü düz paragraf tutar, bu yüzden başlık satırları çıkarılır. */
const plain = (v: string) => v.replace(/^#{1,6}\s+.*$/gm, '').replace(/<\/p>\s*<p[^>]*>/gi, '\n\n').replace(/<[^>]+>/g, '').trim()

async function ask(mode: 'create' | 'rewrite' | 'headline', input: string, rewriteStyle?: 'kisalt' | 'sade'): Promise<Ai> {
  const token = (await auth.currentUser?.getIdToken()) ?? ''
  const res = await fetch('/api/admin/ai-assist', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ mode, input, ...(rewriteStyle ? { rewriteStyle } : {}) }) })
  const data = await parseApiResponse<Ai>(res)
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data
}

export function MobileAiNews() {
  const router = useRouter()
  const [notes, setNotes] = useState('')
  const [d, setD] = useState<{ title: string; spot: string; body: string } | null>(null)
  const [heads, setHeads] = useState<string[]>([])
  const [busy, setBusy] = useState<Busy>(null)
  const [place, setPlace] = useState<Place>({ categoryId: 'gundem', citySlug: '' })
  const [social, setSocial] = useState({ caption: '', story: '' })
  /** Son AI isteğinden önceki gövde: beğenilmeyen sonuç geri alınır */
  const [undo, setUndo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Editörde yazılmış notlar buraya taşınır; baştan yazdırılmaz
  useEffect(() => {
    const saved = readDraft()
    if (saved) setPlace({ categoryId: saved.categoryId || 'gundem', citySlug: saved.citySlug })
    if (saved) setNotes([saved.title, saved.spot, saved.body].filter(Boolean).join('\n\n'))
  }, [])

  const run = async (what: Exclude<Busy, null>) => {
    const style = what === 'kisalt' || what === 'sade' ? what : undefined
    const mode = what === 'kisalt' || what === 'sade' ? 'rewrite' : what
    setBusy(what)
    setError(null)
    try {
      const r = await ask(mode, mode === 'create' ? notes.trim() : mode === 'rewrite' ? d!.body : `${d!.title}\n\n${d!.body}`, style)
      if (mode === 'headline') setHeads(r.headlines ?? [])
      else if (mode === 'rewrite') {
        if (!r.content) throw new Error('AI yeni metin döndürmedi')
        setUndo(d!.body)
        setD((c) => ({ ...c!, body: plain(r.content!) }))
      } else {
        if (!r.content && !r.title) throw new Error('AI taslak döndürmedi')
        setD({ title: r.title ?? '', spot: r.spot ?? r.summary ?? '', body: plain(r.content ?? '') })
        // Editörün taslakta seçtiği kategori ve il, AI önerisinin önündedir
        setPlace((p) => ({ categoryId: p.categoryId && p.categoryId !== 'gundem' ? p.categoryId : r.categoryId || p.categoryId, citySlug: p.citySlug || r.suggestedCitySlug || '' }))
        setSocial({ caption: r.socialCaption ?? '', story: r.socialStorySummary ?? '' })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'AI servisi yanıt vermedi')
    } finally {
      setBusy(null)
    }
  }

  const keep = () => {
    const base = readDraft() ?? emptyDraft()
    if (!writeDraft(d ? { ...base, ...d, ...place, districtSlug: place.citySlug === base.citySlug ? base.districtSlug : '', socialCaption: social.caption, socialStorySummary: social.story } : { ...base, body: notes })) return setError('Bu tarayıcı taslak kaydına izin vermiyor. Metni kopyalayıp editöre yapıştır.')
    router.push('/admin/news/create')
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 pb-40">
      {d ? <MInfo title="AI taslağı hazır" tone="ok">Notlarından üretildi. Yayından önce kontrol et.</MInfo> : <MInfo title="Notlarından taslak hazırla">Yalnız yazdığın bilgiler kullanılmalı. Taslak onay masasından geçmeden yayımlanmaz.</MInfo>}
      {!d ? (
        <label className="block"><span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Olay bilgileri</span>
          <textarea rows={9} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ne oldu? Nerede? Ne zaman? Doğrulanmış bilgiler" className={FIELD} />
        </label>
      ) : (
        <>
          <label className="block"><span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Başlık</span><textarea rows={2} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className={FIELD} /></label>
          {heads.length ? <div className="space-y-2">{heads.map((h) => <button key={h} type="button" onClick={() => setD({ ...d, title: h })} className={cn(M_SECONDARY, 'h-auto w-full justify-start py-2 text-left')}>{h}</button>)}</div> : null}
          <label className="block"><span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Spot</span><textarea rows={3} value={d.spot} onChange={(e) => setD({ ...d, spot: e.target.value })} className={FIELD} /></label>
          <label className="block"><span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Haber gövdesi</span><textarea rows={10} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} className={FIELD} /></label>
          <div role="group" aria-label="Metni AI ile düzenle" className="grid grid-cols-3 gap-2">
            {([['kisalt', 'Kısalt'], ['sade', 'Daha açık'], ['rewrite', 'Yeniden yaz']] as const).map(([id, l]) => <button key={id} type="button" disabled={!!busy || !d.body.trim()} onClick={() => void run(id)} className={cn(M_SECONDARY, 'px-2 text-[14px]')}>{busy === id ? 'Yazılıyor' : l}</button>)}
          </div>
          {undo !== null ? <button type="button" disabled={!!busy} onClick={() => { setD({ ...d, body: undo }); setUndo(null) }} className={cn(M_SECONDARY, 'w-full')}>Önceki metne dön</button> : null}
          <button type="button" disabled={!!busy} onClick={() => void run('headline')} className={M_SECONDARY}>{busy === 'headline' ? 'Aranıyor' : 'Başlık öner'}</button>
          <MobilePlacePick title="İl · kategori önerisi" value={place} onChange={setPlace} hint="Öneri metinden gelir. Yanlışsa buradan değiştir." />
          <details className={cn(M_CARD, 'px-3')}>
            <summary className="flex min-h-[60px] cursor-pointer list-none flex-col justify-center"><span className="text-[15px] font-medium">Sosyal paket önerileri</span><span className="text-[13px] text-[rgb(var(--color-muted))]">Açıklama ve hikâye metni, haberle birlikte kaydedilir</span></summary>
            <div className="space-y-3 pb-3">
              <label className="block"><span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Açıklama</span><textarea rows={4} value={social.caption} onChange={(e) => setSocial({ ...social, caption: e.target.value })} className={FIELD} /></label>
              <label className="block"><span className="text-[13px] font-medium text-[rgb(var(--color-muted))]">Hikâye metni</span><textarea rows={3} value={social.story} onChange={(e) => setSocial({ ...social, story: e.target.value })} className={FIELD} /></label>
              <p className="text-[13px] text-[rgb(var(--color-muted))]">Seslendirme metni, Reels hazırlarken haberden ayrıca yazılır.</p>
            </div>
          </details>
          <MInfo title="İnsan kontrolü gerekli" tone="warn">AI önerisi tek başına yayın izni değildir.</MInfo>
        </>
      )}
      {error ? <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-[14px] text-red-800 dark:text-red-200">{error}. Yazdıkların duruyor; elle sürdürebilirsin.</p> : null}
      <div className={cn(M_BAR, 'grid gap-2')}>
        {d ? <button type="button" onClick={keep} disabled={!!busy} className={M_PRIMARY}>Taslağı kaydet ve incele</button> : (
          <>
            <button type="button" disabled={!!busy || !notes.trim()} onClick={() => void run('create')} className={M_PRIMARY}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Hazırlanıyor</> : <><Sparkles className="h-4 w-4" aria-hidden /> Taslağı hazırla</>}</button>
            {error ? <button type="button" onClick={keep} className={M_SECONDARY}>Elle sürdür</button> : null}
          </>
        )}
      </div>
    </div>
  )
}
