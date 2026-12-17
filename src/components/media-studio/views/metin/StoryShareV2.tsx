'use client'

/** Üretilen videoyu paylaşma: gönderi · önizleme · hesaplar. Gönderim useStoryStudio.share ile, onayla yapılır. */
import { Download, Film, Send, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { StoryStudio } from '@/components/admin/social/StoryStudioPro'
import { CAPTION_MAX } from '@/lib/story/storyProject'
import { btn, Button, EmptyState, Pill, SearchInput, Segmented, Skeleton, type Tone } from '../../ui'
import { Workbench } from '../../ui/Workbench'
import { FrameStage, StagePanel } from './parts'

type Acc = NonNullable<StoryStudio['accounts']>[number]
type Group = 'main' | 'city' | 'other'
export interface ShareCtl {
  S: StoryStudio
  groups: Record<Group, Acc[]>
  accQ: string
  setAccQ: (v: string) => void
  accFilter: 'all' | Group | 'sel'
  setAccFilter: (v: 'all' | Group | 'sel') => void
  matches: (a: Acc) => boolean
  togglePick: (id: string) => void
  chosenCount: number
  chosenSummary: string
  onShare: () => void
  platformLabel: (p: string) => string
}
const GROUP: Record<Group, string> = { main: 'Ana hesaplar', city: 'İl hesapları', other: 'Konu ve diğer hesaplar' }
const ROW: Record<StoryStudio['rows'][number]['state'], [string, Tone]> = { sending: ['Gönderiliyor', 'info'], ok: ['Yayımlandı', 'ok'], failed: ['Hata', 'err'], uncertain: ['Belirsiz', 'warn'] }

export function StoryShareV2({ ratio, ...c }: ShareCtl & { ratio: number }) {
  const { S } = c
  const url = S.p?.render.outputUrl ?? null
  const sending = S.rows.some((r) => r.state === 'sending')
  const order: Group[] = c.accFilter === 'all' || c.accFilter === 'sel' ? ['main', 'city', 'other'] : [c.accFilter]
  const shown = order.map((g) => [g, c.groups[g].filter(c.matches)] as const).filter(([, xs]) => xs.length)
  const long = S.p?.format === 'horizontal' || (S.p?.render.seconds ?? 0) > 180
  const caption = S.draft.caption || S.caption
  return (
    <Workbench
      id="metin-paylas"
      left={{
        title: 'Gönderi',
        size: [360, 300, 480],
        content: (
          <div className="flex h-full flex-col gap-4 p-4">
            <div><span className="st-label">Yayın biçimi</span><Segmented label="Yayın biçimi" value={S.shareFmt} onChange={S.setShareFmt} options={[{ id: 'reel', label: long ? 'Video (YouTube)' : 'Reels / Shorts' }, { id: 'video_story', label: 'Video hikâye' }]} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />{long ? <p className="st-meta mt-2">YouTube’a normal (uzun) video olarak yüklenir. Instagram, Facebook ve Threads dikey ve kısa video ister.</p> : null}</div>
            <div className="flex min-h-[220px] flex-1 flex-col">
              <label htmlFor="share-caption" className="st-label">Açıklama</label>
              <textarea id="share-caption" value={caption} maxLength={CAPTION_MAX} onChange={(e) => S.setD({ caption: e.target.value })} className="st-input st-scroll flex-1 resize-none" />
              <span className="st-meta mt-1.5">{[...caption].length} karakter. Paylaşırken kaydedilir; AI çizimi varsa notu kendiliğinden eklenir.</span>
            </div>
            {url ? <a href={url} target="_blank" rel="noreferrer" className={btn()}><Download aria-hidden="true" /> MP4 indir</a> : null}
          </div>
        ),
      }}
      center={{
        title: 'Önizleme',
        content: <StagePanel>{url ? <FrameStage ratio={ratio}>{() => <video src={url} controls playsInline className="h-full w-full bg-black object-contain" />}</FrameStage> : <EmptyState icon={Film} title="Video bulunamadı" />}</StagePanel>,
      }}
      right={{
        title: 'Hesaplar',
        size: [440, 340, 560],
        content: (
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 gap-2 p-3">
              <SearchInput value={c.accQ} onChange={c.setAccQ} placeholder="Hesap ya da il" label="Hesap ara" className="flex-1" />
              <select aria-label="Hesap grubu" value={c.accFilter} onChange={(e) => c.setAccFilter(e.target.value as typeof c.accFilter)} className="st-input w-[150px] shrink-0">
                <option value="all">Tümü</option>
                <option value="main">Ana hesaplar</option>
                <option value="city">İl hesapları</option>
                <option value="other">Konu / diğer</option>
                <option value="sel">Seçili ({c.chosenCount})</option>
              </select>
            </div>
            <div className="st-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-3">
              {!S.accounts ? <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : !shown.length ? <EmptyState compact icon={Users} title="Hesap bulunamadı" text={S.accounts.length ? 'Aramayı ya da grubu değiştirin.' : 'Bu biçimde paylaşabilecek bağlı hesap yok.'} /> : (
                shown.map(([g, xs]) => (
                  <div key={g} className="mb-4">
                    <h3 className="mb-1 text-[13px] font-semibold text-[rgb(var(--color-muted))]">{GROUP[g]}</h3>
                    <ul>
                      {xs.map((a) => (
                        <li key={a.accountId}>
                          <label className={cn('flex min-h-11 items-center gap-3 rounded-lg px-2 py-1.5', a.selectable ? 'cursor-pointer hover:bg-[rgb(var(--color-surface))]' : 'opacity-60')}>
                            <input type="checkbox" className="st-check" disabled={!a.selectable} checked={S.picked.has(a.accountId)} onChange={() => c.togglePick(a.accountId)} />
                            <span className="min-w-0 flex-1"><span className="block truncate text-[14px] font-semibold">{a.displayName}</span>{a.reason ? <span className="block text-[12px] text-[rgb(var(--st-warn))]">{a.reason}</span> : null}</span>
                            <Pill>{c.platformLabel(a.platform)}</Pill>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
            {S.rows.length ? (
              <ul aria-live="polite" className="st-scroll max-h-44 shrink-0 space-y-2 overflow-y-auto border-t border-[rgb(var(--border-subtle))] p-3">
                {S.rows.map((r) => <li key={r.accountId} className="text-[13px]"><span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate font-semibold">{r.label}</span><Pill tone={ROW[r.state][1]}>{ROW[r.state][0]}</Pill></span><span className="st-meta">{r.text}</span></li>)}
              </ul>
            ) : null}
          </div>
        ),
      }}
      footer={
        <>
          <p className="min-w-0 flex-1 truncate text-[14px]">{c.chosenCount ? <><b>{c.chosenCount} hesap</b> · {c.chosenSummary}</> : 'Paylaşmak için hesap seçin'}</p>
          <Button variant="primary" icon={Send} busy={sending} disabled={!c.chosenCount} onClick={c.onShare}>Şimdi paylaş</Button>
        </>
      }
    />
  )
}
