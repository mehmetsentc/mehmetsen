'use client'

/** Seslendirme Stüdyosu: solda bölümler (telefonda açılır seçim), sağda tek bölüm. Durum ReelsStudioSettings'ten gelir. */
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ChevronRight, MapPin, type LucideIcon } from 'lucide-react'
import { reelsCall, TIER_TEXT } from '@/components/admin/social/reelsApi'
import { shortChars, type TtsUsage } from '@/components/admin/social/TtsUsageMeters'
import { CHARACTER_PRESETS } from '@/lib/characters/characterPresets'
import { LOOK_LABEL } from '@/lib/reels/categoryLook'
import { REEL_TEMPLATES } from '@/lib/reels/reelTemplates'
import { GRAPHIC_HINT, GRAPHIC_LABEL, GRAPHIC_TYPES } from '@/lib/story/storyGraphic'
import { MOTION_INFO, MOTION_PACKS } from '@/lib/story/storyMotion'
import { STORY_STYLES, STYLE_THEME } from '@/lib/story/storyProject'
import { cn } from '@/lib/utils'
import { ErrorState, Panel, Pill, Skeleton } from '../../ui'
import { Fold } from './bits'
import { SectionHead } from './voiceBits'

export interface VoiceSection { id: string; label: string; icon: LucideIcon }
export const CITY_SECTION: VoiceSection = { id: 'iller', label: 'İl ses ve renk', icon: MapPin }

export function VoiceStudioV2({ sections, current, onGo, children }: { sections: readonly VoiceSection[]; current: string; onGo: (id: string) => void; children: ReactNode }) {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[216px_minmax(0,1fr)] lg:gap-6">
      <select aria-label="Bölüm" value={current} onChange={(e) => onGo(e.target.value)} className="st-input h-11 font-semibold lg:hidden">
        {sections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      <nav aria-label="Seslendirme bölümleri" className="sticky top-4 space-y-0.5 max-lg:hidden">
        {sections.map((s) => {
          const on = s.id === current
          return (
            <button key={s.id} type="button" aria-current={on ? 'page' : undefined} onClick={() => onGo(s.id)} className={cn('flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-[14px]', on ? 'bg-[rgb(var(--st-brand-soft))] font-semibold text-[rgb(var(--st-brand-ink))]' : 'font-medium text-[rgb(var(--color-body))] hover:bg-[rgb(var(--color-surface))]')}>
              <s.icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="truncate">{s.label}</span>
            </button>
          )
        })}
      </nav>
      <div className="min-w-0 space-y-4">{children}</div>
    </div>
  )
}

export function SectionLoading({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (error) return <Panel><ErrorState text={error} onRetry={onRetry} /></Panel>
  return <div className="space-y-4" aria-busy="true" aria-label="Yükleniyor"><Skeleton className="h-12 w-2/3" /><Skeleton className="h-28" /><Skeleton className="h-80" /></div>
}

const ORDER = ['standard', 'wavenet', 'chirp', 'neural2', 'studio']
/** Bu ayki ses kotası. `refresh` değişince yeniden okunur; okunamazsa hiçbir şey göstermez. */
export function VoiceQuota({ refresh }: { refresh: number }) {
  const [u, setU] = useState<TtsUsage | null>(null)
  useEffect(() => {
    void reelsCall<{ usage: TtsUsage }>('GET', '/api/admin/social/reels/tts-usage').then((r) => r.ok && setU(r.data.usage))
  }, [refresh])
  if (!u?.tiers?.length) return null
  const tiers = ORDER.flatMap((id) => u.tiers.filter((t) => t.tier === id))
  return (
    <Panel title="Bu ay kalan ücretsiz ses" action={<span className="st-meta max-sm:hidden">{u.overageApproved ? 'Bu ay ücretli kullanım onaylı' : 'Sınırda durur, onaysız ücretliye geçmez'}</span>} bodyClassName="p-0">
      <dl className="grid grid-cols-3 sm:grid-cols-5">
        {tiers.map((t) => {
          const used = t.cap ? Math.min(1, t.used / t.cap) : 0
          return (
            <div key={t.tier} className="min-w-0 p-4 max-sm:px-3" title={`${t.used.toLocaleString('tr-TR')} / ${t.cap.toLocaleString('tr-TR')} karakter kullanıldı`}>
              <dt className="st-meta">{TIER_TEXT[t.tier] ?? t.tier}</dt>
              <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-[rgb(var(--color-text))]">{shortChars(Math.max(0, t.cap - t.used))}</dd>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-[rgb(var(--color-surface))]"><span className={cn('block h-full rounded-full', used >= 0.9 ? 'bg-[rgb(var(--st-err))]' : used >= 0.7 ? 'bg-[rgb(var(--st-warn))]' : 'bg-[rgb(var(--st-ok))]')} style={{ width: `${used * 100}%` }} /></div>
            </div>
          )
        })}
      </dl>
    </Panel>
  )
}

/* ── Rehber ── listeler koddaki gerçek tanımlardan üretilir; StudioGuide eski ekranlar için değişmeden durur. */
const TASKS = [
  { need: 'Haberi kısa videoya çevirmek', how: 'Haberi seçin, kategori kartıyla üretin.', href: '/admin/media-studio/reels' },
  { need: 'Haberin kendi videosunu kullanmak', how: '«Videolu» filtresinden seçin ya da kütüphaneden bağlayın.', href: '/admin/media-studio/reels' },
  { need: 'Grafikli, bölümlü açıklayıcı haber', how: 'Metinden Video\'da «Dosya / soruşturma» türüyle planlayın.', href: '/admin/video?start=text' },
  { need: 'Yüzü ya da plakayı gizlemek', how: 'Metinden Video\'da sahneyi açıp gizlenecek yere kutu çizin.', href: '/admin/video?start=text' },
  { need: 'Karakterli skeç ya da hikâye', how: 'Karakteri onaylayın, sonra «Bu karakterle video»ya basın.', href: '/admin/karakter-studyosu' },
  { need: 'Karakteri konuşturmak', how: 'Metinden Video\'da sahneyi hareketlendirin; sahne başına ücretlidir.', href: '/admin/video?start=text' },
] as const
type Cost = 'ucretsiz' | 'kota' | 'ucretli'
const COST = { ucretsiz: ['Ücretsiz', 'ok'], kota: ['Ücretsiz kota', 'neutral'], ucretli: ['Ücretli', 'warn'] } as const
const TOOLS: Array<{ title: string; what: string; cost: Cost; list?: string[] }> = [
  { title: 'Kategori kartı', what: 'Şablon seçilmezse haberin kategorisine göre hazırlanan görünüm.', cost: 'ucretsiz', list: Object.values(LOOK_LABEL) },
  { title: 'Reels şablonları', what: 'Belirli bir görünüm istediğinizde seçilir.', cost: 'ucretsiz', list: REEL_TEMPLATES.map((t) => `${t.label}: ${t.description}`) },
  { title: 'Sunucular ve sesler', what: 'Haber sunucusu ve seslendirme sesi.', cost: 'kota' },
  { title: 'Metinden Video türleri', what: 'Anlatım dilini, başlığı, sesi ve müziği birlikte değiştirir.', cost: 'ucretsiz', list: STORY_STYLES.filter((s) => STYLE_THEME[s].genre).map((s) => `${STYLE_THEME[s].label}: ${STYLE_THEME[s].hint}`) },
  { title: 'Hareket dili', what: 'Fotoğrafların hareketi ve sahne geçişleri.', cost: 'ucretsiz', list: MOTION_PACKS.filter((m) => m !== 'otomatik').map((m) => `${MOTION_INFO[m].label}: ${MOTION_INFO[m].hint}`) },
  { title: 'Bilgi grafikleri', what: 'Sayı, karşılaştırma, akış ve belge sahneleri.', cost: 'ucretsiz', list: GRAPHIC_TYPES.map((t) => `${GRAPHIC_LABEL[t]}: ${GRAPHIC_HINT[t]}`) },
  { title: 'AI çizim', what: 'Görüntüsü olmayan sahneye temsili çizim; videoda belirtilir.', cost: 'kota' },
  { title: 'Hazır karakterler', what: 'Seçince form dolar; iki adaydan birini onaylarsınız.', cost: 'kota', list: CHARACTER_PRESETS.map((c) => `${c.name}, ${c.group}`) },
  { title: 'Karakteri sahnenin içinde çizme', what: 'Ortama yapıştırma ücretsizdir; sahnenin içinde çizim yaklaşık 0,04 dolar.', cost: 'ucretli' },
  { title: 'Hareketlendirme ve dudak senkronu', what: 'Taslak saniyesi yaklaşık 0,005 dolar, 720p yaklaşık 0,02 dolar; aylık bütçeyle sınırlı.', cost: 'ucretli' },
]

export function GuideV2() {
  return (
    <div className="space-y-4">
      <SectionHead title="Rehber" text="Yapmak istediğiniz işi seçin, ilgili ekran açılır." />
      <Panel bodyClassName="p-0">
        <ul className="grid sm:grid-cols-2">
          {TASKS.map((t) => (
            <li key={t.need} className="min-w-0 border-b border-[rgb(var(--border-subtle))]">
              <Link href={t.href} className="flex h-full min-h-16 items-center gap-3 px-4 py-3 hover:bg-[rgb(var(--color-surface))]">
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold text-[rgb(var(--color-text))]">{t.need}</span><span className="st-meta mt-0.5 block">{t.how}</span></span>
                <ChevronRight className="h-[18px] w-[18px] shrink-0 text-[rgb(var(--color-muted))]" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Araçlar ve ücretler" bodyClassName="divide-y divide-[rgb(var(--border-subtle))] p-0">
        {TOOLS.map((t) => (
          <div key={t.title} className="px-4 py-3">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[14px] font-semibold text-[rgb(var(--color-text))]">{t.title}</p><p className="st-meta mt-0.5">{t.what}</p></div><Pill tone={COST[t.cost][1]}>{COST[t.cost][0]}</Pill></div>
            {t.list ? <div className="mt-2 [&>details]:border-t-0"><Fold title={`${t.list.length} seçenek`}><ul className="st-meta grid gap-x-6 gap-y-1.5 sm:grid-cols-2">{t.list.map((x) => <li key={x}>{x}</li>)}</ul></Fold></div> : null}
          </div>
        ))}
      </Panel>
    </div>
  )
}
