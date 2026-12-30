'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ListChecks } from 'lucide-react'
import { cn } from '@/lib/utils'
import { customerPublishPlatforms } from '@/lib/social/providers/platforms'
import { customerPublishSpec, PROVIDERS } from '@/lib/social/providers/registry'
import type { ContentStatus, ContentTarget, PlatformTexts, TargetStatus, TestTargetResult, WorkspaceContent } from '@/lib/social/studio/content'
import { fromZonedInput } from '@/lib/social/studio/time'
import { describeTikTokChoices, type TikTokChoices } from '@/lib/social/studio/tiktokOptions'
import type { PublicMedia } from '@/lib/social/studio/media'
import type { StudioAccount } from '@/lib/social/studio/view'
import { useResource, useWorkspace } from './StudioProvider'
import { TikTokDeclaration, TikTokOptions } from './TikTokOptions'
import { btn, btnPrimary, card, Empty, fmtDate, input, Loading, Notice, PageHead, Pill, ProviderMark, providerName, type Tone } from './ui'

const STATUS: Record<ContentStatus, [Tone, string]> = {
  draft: ['off', 'Taslak'],
  submitted: ['warn', 'Onay bekliyor'],
  approved: ['ok', 'Onaylandı'],
  rejected: ['bad', 'Reddedildi'],
  test_published: ['ok', 'Deneme tamamlandı'],
  scheduled: ['warn', 'Zamanlandı'],
  publishing: ['warn', 'Yayınlanıyor'],
  published: ['ok', 'Yayınlandı'],
  partial: ['warn', 'Kısmen yayınlandı'],
  failed: ['bad', 'Yayınlanamadı'],
  uncertain: ['warn', 'Sonuç belirsiz'],
  cancelled: ['off', 'İptal edildi'],
  removed: ['off', 'Platformdan silindi'],
}
const TARGET: Record<TargetStatus, [Tone, string]> = {
  QUEUED: ['off', 'Sırada'],
  PROCESSING: ['warn', 'Gönderiliyor'],
  PUBLISHED: ['ok', 'Yayınlandı'],
  FAILED: ['bad', 'Yayınlanamadı'],
  UNCERTAIN: ['warn', 'Belirsiz'],
  CANCELLED: ['off', 'İptal'],
  REMOVED: ['off', 'Silindi'],
}
const EDITABLE: ContentStatus[] = ['draft', 'submitted', 'approved', 'rejected', 'test_published', 'scheduled', 'failed', 'cancelled']

export function ContentComposer() {
  const { ws, can, call } = useWorkspace()
  const accounts = useResource<{ accounts: StudioAccount[]; nextCursor: string | null }>('/accounts?limit=100&status=active')
  const media = useResource<{ media: PublicMedia[] }>('/media')
  const [text, setText] = useState('')
  const [texts, setTexts] = useState<PlatformTexts>({})
  const [tiktok, setTiktok] = useState<Record<string, TikTokChoices>>({})
  const [link, setLink] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const existing = useResource<{ content: WorkspaceContent[] }>(editing ? '/content' : null)
  const [filled, setFilled] = useState(false)
  const [targets, setTargets] = useState<string[]>([])
  const [files, setFiles] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => setEditing(new URLSearchParams(window.location.search).get('id')), [])
  useEffect(() => {
    const c = editing && !filled ? existing.data?.content.find((x) => x.id === editing) : null
    if (!c) return
    setText(c.text)
    setTexts(c.texts)
    setTiktok(c.tiktok ?? {})
    setLink(c.link ?? '')
    setTargets(c.accountIds)
    setFiles(c.mediaIds)
    setFilled(true)
  }, [editing, filled, existing.data])
  const toggle = (set: React.Dispatch<React.SetStateAction<string[]>>, id: string) => set((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    const r = await call(editing ? `/content/${encodeURIComponent(editing)}` : '/content', { method: editing ? 'PATCH' : 'POST', body: { text, texts, ...(ws.tiktokOpen ? { tiktok } : {}), link: link.trim(), accountIds: targets, mediaIds: files } })
    setBusy(false)
    if (!r.ok) return setNotice({ ok: false, text: r.error })
    if (editing) return setNotice({ ok: true, text: 'Değişiklik kaydedildi. Önceki onay artık geçerli değil.' })
    setText('')
    setTexts({})
    setTiktok({})
    setLink('')
    setTargets([])
    setFiles([])
    setNotice({ ok: true, text: 'Taslak kaydedildi.' })
  }

  const variants = customerPublishPlatforms(ws.tiktokOpen).filter((p) => targets.some((t) => t.startsWith(`${p}_`)))
  const tiktokAccounts = ws.tiktokOpen ? (accounts.data?.accounts.filter((a) => a.platform === 'tiktok' && targets.includes(a.id)) ?? []) : []
  const video = media.data?.media.find((m) => files.includes(m.id) && m.contentType.startsWith('video/')) ?? null

  return (
    <>
      <PageHead title={editing ? 'İçeriği Düzenle' : 'İçerik Oluştur'}>Metni yazın, medya ve hedef hesapları seçin. Kaydedilen taslak Yayın Kuyruğu’nda ilerler.</PageHead>
      {notice ? (
        <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>
          {notice.text} {notice.ok ? <Link href="/social-studio/queue" className="font-semibold underline">Yayın Kuyruğu’nu aç</Link> : null}
        </Notice>
      ) : null}
      <form onSubmit={(e) => void save(e)} className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <div className={cn(card, 'p-5')}>
          <label htmlFor="content-text" className="text-sm font-semibold">Metin</label>
          <textarea id="content-text" rows={9} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className={cn(input, 'mt-2 h-auto py-2 leading-relaxed')} />
          <p className="mt-1 text-right text-xs tabular-nums text-[rgb(var(--text-secondary))]">{text.length} / 5.000</p>
          {variants.length ? (
            <fieldset className="mt-3">
              <legend className="text-sm font-semibold">Platforma özel metin <span className="font-normal text-[rgb(var(--text-secondary))]">(isteğe bağlı)</span></legend>
              <div className="mt-2 grid gap-2">
                {variants.map((p) => {
                  const own = texts[p]
                  const len = (own ?? text).length
                  const max = customerPublishSpec(p, ws.tiktokOpen)!.textMax
                  return (
                    <div key={p}>
                      <label className="flex min-h-10 items-center gap-3 text-sm">
                        <input type="checkbox" className="h-4 w-4" checked={own !== undefined} onChange={(e) => setTexts(({ [p]: _old, ...rest }) => (e.target.checked ? { ...rest, [p]: text } : rest))} />
                        <ProviderMark id={p} />
                        <span className="min-w-0 flex-1">{PROVIDERS[p].name} için ayrı metin yaz</span>
                        <span className={cn('text-xs tabular-nums', len > max ? 'font-semibold text-red-700' : 'text-[rgb(var(--text-secondary))]')}>{len.toLocaleString('tr-TR')} / {max.toLocaleString('tr-TR')}</span>
                      </label>
                      {own !== undefined ? <textarea aria-label={`${PROVIDERS[p].name} metni`} rows={4} maxLength={5000} value={own} onChange={(e) => setTexts((v) => ({ ...v, [p]: e.target.value }))} className={cn(input, 'h-auto py-2 leading-relaxed')} /> : null}
                    </div>
                  )
                })}
              </div>
            </fieldset>
          ) : null}
          <label htmlFor="content-link" className="mt-4 block text-sm font-semibold">Bağlantı <span className="font-normal text-[rgb(var(--text-secondary))]">(Facebook ve Threads, dosyasız gönderide)</span></label>
          <input id="content-link" type="url" inputMode="url" placeholder="https://" maxLength={2000} value={link} onChange={(e) => setLink(e.target.value)} className={cn(input, 'mt-2')} />
          <fieldset className="mt-4">
            <legend className="text-sm font-semibold">Medya</legend>
            {media.loading ? <Loading /> : null}
            {media.data?.media.length === 0 ? <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">Henüz dosya yok. {can('media:upload') ? <Link className="underline" href="/social-studio/creative">Kreatif Stüdyo’dan yükleyin</Link> : null}</p> : null}
            <div className="mt-2 grid gap-1">
              {media.data?.media.map((m) => (
                <label key={m.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-[rgb(var(--color-surface))]">
                  <input type="checkbox" className="h-4 w-4" checked={files.includes(m.id)} onChange={() => toggle(setFiles, m.id)} />
                  <span className="min-w-0 flex-1 truncate">{m.fileName}</span>
                  {m.width && m.height ? <span className="text-xs tabular-nums text-[rgb(var(--text-secondary))]">{m.width}×{m.height}</span> : null}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <div className={cn(card, 'p-5')}>
          <fieldset>
            <legend className="text-sm font-semibold">Hedef hesaplar</legend>
            {accounts.loading ? <Loading /> : null}
            {accounts.data?.accounts.length === 0 ? <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">Etkin hesap yok.</p> : null}
            <div className="mt-2 grid max-h-[340px] gap-1 overflow-y-auto">
              {accounts.data?.accounts.map((a) => (
                <label key={a.id} className="flex min-h-10 items-center gap-3 rounded-lg px-2 text-sm hover:bg-[rgb(var(--color-surface))]">
                  <input type="checkbox" className="h-4 w-4" checked={targets.includes(a.id)} onChange={() => toggle(setTargets, a.id)} />
                  <ProviderMark id={a.platform} />
                  <span className="min-w-0 flex-1 truncate">{a.displayName}</span>
                  {!customerPublishSpec(a.platform, ws.tiktokOpen) ? <span className="text-xs text-[rgb(var(--text-secondary))]">Yayın yok</span> : !a.publishReady ? <span className="text-xs text-amber-900">Hazır değil</span> : null}
                </label>
              ))}
            </div>
            {accounts.data?.nextCursor ? <p className="mt-2 text-xs text-[rgb(var(--text-secondary))]">İlk 100 etkin hesap gösteriliyor.</p> : null}
          </fieldset>
          {tiktokAccounts.map((a) => <TikTokOptions key={a.id} account={a} video={video} value={tiktok[a.id]} onChange={(next) => setTiktok((v) => ({ ...v, [a.id]: next }))} />)}
          <button type="submit" className={cn(btnPrimary, 'mt-5 w-full')} disabled={busy || (!text.trim() && !Object.values(texts).some((t) => t?.trim()) && !link.trim() && files.length === 0)}>
            {busy ? 'Kaydediliyor' : editing ? 'Değişikliği kaydet' : 'Taslağı kaydet'}
          </button>
        </div>
      </form>
    </>
  )
}

export function ContentQueue() {
  const { ws, can, call } = useWorkspace()
  const r = useResource<{ content: WorkspaceContent[] }>('/content')
  const [busy, setBusy] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<string | null>(null)
  const [when, setWhen] = useState('')
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  const running = !!r.data?.content.some((c) => c.status === 'publishing')
  const reload = r.reload
  useEffect(() => {
    // Yayın sunucuda sürer; sayfa yalnız sonucu okur.
    if (!running) return
    const t = setInterval(reload, 4000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running])

  async function publish(id: string) {
    const at = when ? fromZonedInput(when, ws.timezone) : null
    if (when && !at) return setNotice({ ok: false, text: 'Bu saat, saat değişikliği nedeniyle o gün yok. Başka bir saat seçin.' })
    setBusy(id)
    const res = await call(`/content/${encodeURIComponent(id)}`, { method: 'POST', body: { action: 'publish', ...(at ? { scheduledAt: at } : {}) } })
    setBusy(null)
    if (res.ok) setConfirm(null)
    setNotice(res.ok ? { ok: true, text: at ? `Yayın zamanlandı: ${fmtDate(at, ws.timezone)}` : 'Yayın başladı. Sonuç her hesap için aşağıda görünür.' } : { ok: false, text: res.error })
    r.reload()
  }
  async function check(id: string, accountId: string) {
    setBusy(id)
    const res = await call<{ target: ContentTarget }>(`/content/${encodeURIComponent(id)}`, { method: 'POST', body: { action: 'check', accountId } })
    setBusy(null)
    setNotice(!res.ok ? { ok: false, text: res.error } : res.data.target.status === 'PUBLISHED' ? { ok: true, text: 'Gönderi platformda bulundu.' } : { ok: false, text: res.data.target.status === 'FAILED' ? 'Platformda yayınlanmadığı doğrulandı.' : 'Sonuç hâlâ belirsiz. Hesabı platformda elle denetleyin.' })
    r.reload()
  }

  async function act(id: string, action: 'submit' | 'approve' | 'reject' | 'test_publish' | 'cancel', done: string) {
    setBusy(id)
    const res = await call<{ results?: TestTargetResult[] }>(`/content/${encodeURIComponent(id)}`, { method: 'POST', body: { action } })
    setBusy(null)
    const failed = res.ok ? (res.data.results ?? []).filter((x) => !x.ok).length : 0
    setNotice(res.ok ? (failed ? { ok: false, text: `${failed} hedef denemeyi geçemedi. Nedenleri aşağıda.` } : { ok: true, text: done }) : { ok: false, text: res.error })
    r.reload()
  }

  return (
    <>
      <PageHead title="Yayın Kuyruğu" actions={can('content:draft') ? <Link className={btnPrimary} href="/social-studio/create">İçerik oluştur</Link> : null}>
        {ws.publishOpen ? 'Hazır içerikleri hesaplarınızda yayınlayın, sonuçlarını hesap hesap izleyin.' : ws.isTest ? 'Deneme yayını hedefleri ve kuralları denetler; hiçbir platforma gönderilmez.' : 'Platforma yayın henüz açık değil. İçerik hazırlama ve onay kullanılabilir.'}
      </PageHead>
      {notice ? <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}
      {r.error ? <Notice tone="bad">{r.error}</Notice> : null}
      {r.loading ? <Loading label="İçerikler yükleniyor" /> : null}
      {r.data?.content.length === 0 ? <Empty icon={ListChecks} title="Kuyruk boş">Hazırlanan içerikler, onayları ve deneme sonuçları burada görünür.</Empty> : null}
      <ul className="grid gap-3">
        {r.data?.content.map((c) => {
          const [tone, label] = STATUS[c.status]
          const off = busy !== null
          const targets = Object.entries(c.targets)
          const canSend = ws.publishOpen && can('content:publish') && c.accountIds.length > 0 && (ws.approvalRequired ? !!c.approval && ['approved', 'failed', 'partial', 'cancelled'].includes(c.status) : ['draft', 'approved', 'test_published', 'failed', 'partial', 'cancelled'].includes(c.status))
          return (
            <li key={c.id} className={cn(card, 'p-5')}>
              <div className="flex flex-wrap items-center gap-2 text-sm text-[rgb(var(--text-secondary))]">
                <Pill tone={tone}>{label}</Pill>
                <span>{fmtDate(c.updatedAt, ws.timezone)}</span>
                <span>{c.accountIds.length} hesap, {c.mediaIds.length} medya</span>
                {c.status === 'scheduled' && c.scheduledAt ? <span className="font-semibold text-[rgb(var(--color-text))]">Yayın saati: {fmtDate(c.scheduledAt, ws.timezone)}</span> : null}
              </div>
              <p className="mt-3 max-w-[75ch] whitespace-pre-wrap break-words text-sm leading-relaxed">{c.text || 'Metinsiz içerik'}</p>
              {customerPublishPlatforms(true).map((p) => (c.texts[p] ? <p key={p} className="mt-2 max-w-[75ch] whitespace-pre-wrap break-words text-sm"><span className="font-semibold">{providerName(p)} metni:</span> {c.texts[p]}</p> : null))}
              {c.link ? <p className="mt-1 break-all text-sm text-[rgb(var(--text-secondary))]">{c.link}</p> : null}
              {Object.entries(c.tiktok ?? {}).map(([id, t]) => <p key={id} className="mt-1 text-sm text-[rgb(var(--text-secondary))]"><span className="font-semibold">TikTok{c.targets[id] ? ` ${c.targets[id].label}` : ''}:</span> {describeTikTokChoices(t)}</p>)}
              {targets.length ? (
                <ul aria-label="Yayın sonuçları" className="mt-4 grid gap-2 rounded-[10px] bg-[rgb(var(--color-surface))] p-3 text-sm">
                  {targets.map(([id, t]) => (
                    <li key={id} className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      <Pill tone={TARGET[t.status][0]}>{TARGET[t.status][1]}</Pill>
                      <span className="font-medium">{providerName(t.platform)} {t.label}</span>
                      {t.permalink ? <a href={t.permalink} target="_blank" rel="noopener noreferrer" className="font-semibold underline">Gönderiyi aç</a> : null}
                      {t.message ? <span className="text-[rgb(var(--text-secondary))]">{t.message}</span> : null}
                      {t.status === 'FAILED' && t.category === 'ACCOUNT' ? <Link href="/social-studio/accounts" className="font-semibold underline">Hesabı yeniden bağla</Link> : null}
                      {t.status === 'UNCERTAIN' && can('content:publish') ? <button type="button" className={btn} disabled={off} onClick={() => void check(c.id, id)}>Platformda denetle</button> : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {c.test ? (
                <div className="mt-4 rounded-[10px] bg-[rgb(var(--color-surface))] p-3 text-sm">
                  <p className="font-semibold">Deneme — platforma gönderilmedi. {fmtDate(c.test.at, ws.timezone)}</p>
                  <ul className="mt-2 grid gap-1.5">
                    {c.test.results.map((t) => (
                      <li key={t.accountId} className="flex flex-wrap items-center gap-2">
                        <Pill tone={t.ok ? 'ok' : 'bad'}>{t.ok ? 'Uygun' : 'Uygun değil'}</Pill>
                        <span>{providerName(t.platform)} {t.label}</span>
                        {t.reason ? <span className="text-[rgb(var(--text-secondary))]">{t.reason}</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {confirm === c.id ? (
                <div className="mt-4 rounded-[10px] border border-[rgb(var(--color-border))] p-4 text-sm">
                  <p className="font-semibold">{c.accountIds.length} hesapta yayınlanacak. Yayın geri alınamaz; gönderiyi sonradan silmek platforma göre değişir.</p>
                  {ws.tiktokOpen && Object.keys(c.tiktok ?? {}).length ? <p className="mt-2"><TikTokDeclaration branded={Object.values(c.tiktok).some((t) => t.brandedContent)} /> TikTok videoyu birkaç dakika işleyebilir.</p> : null}
                  <label htmlFor={`when-${c.id}`} className="mt-3 block">Yayın saati <span className="text-[rgb(var(--text-secondary))]">({ws.timezone} saati; boş bırakırsanız şimdi)</span></label>
                  <input id={`when-${c.id}`} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={cn(input, 'mt-1 max-w-[260px]')} />
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={btnPrimary} disabled={off} onClick={() => void publish(c.id)}>{when ? 'Zamanla' : 'Şimdi yayınla'}</button>
                    <button type="button" className={btn} disabled={off} onClick={() => setConfirm(null)}>Vazgeç</button>
                  </div>
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2 empty:hidden">
                {canSend && confirm !== c.id ? <button className={btnPrimary} disabled={off} onClick={() => { setWhen(''); setConfirm(c.id) }}>{targets.length ? 'Kalanları yayınla' : 'Yayınla'}</button> : null}
                {can('content:cancel') && targets.some(([, t]) => t.status === 'QUEUED') ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'cancel', 'Yayın iptal edildi.')}>Yayını iptal et</button> : null}
                {can('content:draft') && EDITABLE.includes(c.status) ? <Link className={btn} href={`/social-studio/create?id=${encodeURIComponent(c.id)}`}>Düzenle</Link> : null}
                {can('content:draft') && (c.status === 'draft' || c.status === 'rejected') ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'submit', 'Onaya gönderildi.')}>Onaya gönder</button> : null}
                {can('content:approve') && c.status === 'submitted' ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'approve', 'Onaylandı.')}>Onayla</button> : null}
                {can('content:approve') && c.status === 'submitted' ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'reject', 'Reddedildi.')}>Reddet</button> : null}
                {ws.isTest && can('content:publish') && c.accountIds.length > 0 && !['scheduled', 'publishing', 'published', 'partial', 'uncertain'].includes(c.status) ? <button className={btn} disabled={off} onClick={() => void act(c.id, 'test_publish', 'Deneme tamamlandı. Platforma gönderilmedi.')}>Deneme yayını</button> : null}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
