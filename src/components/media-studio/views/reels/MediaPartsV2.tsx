'use client'

/** Medya projesinin V2 formları: hak kaydı, yeni proje ve paylaşım. Durum ve istekler MediaProjectStudio'dadır. */
import { useState } from 'react'
import { SearchX, Send, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { foldTr } from '@/lib/reels/templateGallery'
import { ReelsVideoPicker, type PickedVideo } from '@/components/admin/social/ReelsVideoPicker'
import { PLATFORM_NAME, RIGHTS_KINDS, RIGHTS_TEXT, type MediaRights, type MediaShareFormat, type MediaSharePlatform, type RightsKind } from '@/lib/media/mediaProject'
import { Button, EmptyState, Field, Note, Pill, SearchInput, Segmented, Skeleton, type Tone } from '../../ui'

export function RightsV2({ value, onChange }: { value: MediaRights; onChange: (r: MediaRights) => void }) {
  return (
    <div className="space-y-3">
      <Field label="Kullanım hakkı (zorunlu)">
        <select value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as RightsKind })} className="st-input">
          {RIGHTS_KINDS.map((k) => <option key={k} value={k}>{RIGHTS_TEXT[k]}</option>)}
        </select>
      </Field>
      {value.kind !== 'owned' ? (
        <Field label="Kaynak (video sahibi)" hint="Paylaşımda «Kaynak: …» olarak yazılır.">
          <input value={value.sourceName ?? ''} maxLength={120} onChange={(e) => onChange({ ...value, sourceName: e.target.value })} className="st-input" placeholder="Örnek: Valilik, DHA" />
        </Field>
      ) : null}
      {value.kind === 'permission' || value.kind === 'user_submitted' || value.kind === 'licensed' ? (
        <Field label="İzin nerede kayıtlı" hint="Belgenin içeriği değil, yeri: e-posta tarihi, sözleşme no, mesaj.">
          <input value={value.note ?? ''} maxLength={500} onChange={(e) => onChange({ ...value, note: e.target.value })} className="st-input" placeholder="Örnek: 05.11 e-posta onayı" />
        </Field>
      ) : null}
      {value.kind === 'found_online' ? <Note tone="warn">İzinsiz video hazırlanabilir ama paylaşılamaz. Meta, izinsiz yeniden paylaşımda hesabın erişimini ve gelirini düşürüyor; önce sahibinden izin alın.</Note> : null}
    </div>
  )
}

export interface NewProjectCtl {
  video: PickedVideo | null
  setVideo: (v: PickedVideo | null) => void
  title: string
  setTitle: (v: string) => void
  rights: MediaRights
  setRights: (r: MediaRights) => void
  busy: boolean
  error: string | null
  create: () => void
  cancel: () => void
}
export function NewProjectV2({ c }: { c: NewProjectCtl }) {
  return (
    <div className="space-y-5">
      <div>
        <span className="st-label">Video</span>
        <ReelsVideoPicker value={c.video} onChange={c.setVideo} />
      </div>
      <Field label="Proje adı">
        <input value={c.title} maxLength={140} onChange={(e) => c.setTitle(e.target.value)} className="st-input" placeholder={c.video?.title ?? 'Örnek: Sağanak sonrası cadde'} />
      </Field>
      <RightsV2 value={c.rights} onChange={c.setRights} />
      {c.error ? <Note tone="err">{c.error}</Note> : null}
      <div className="flex justify-end gap-2 border-t border-[rgb(var(--border-subtle))] pt-4">
        <Button onClick={c.cancel}>Vazgeç</Button>
        <Button variant="primary" busy={c.busy} disabled={!c.video} title={c.video ? undefined : 'Önce video seçin ya da yükleyin'} onClick={c.create}>Projeyi oluştur</Button>
      </div>
    </div>
  )
}

type Account = { accountId: string; platform: MediaSharePlatform; displayName: string; username: string | null; selectable: boolean; reason: string | null; /** UI-OS-1: neden uygun (yalnız gösterim) */ matchReason?: string | null }
type Row = { accountId: string; label: string; state: 'sending' | 'ok' | 'failed' | 'uncertain'; text: string }
export interface MediaShareCtl {
  name: string
  seconds: number
  format: MediaShareFormat
  setFormat: (f: MediaShareFormat) => void
  accounts: Account[] | null
  sel: string[]
  toggle: (id: string) => void
  rows: Row[]
  busy: boolean
  confirm: boolean
  setConfirm: (v: boolean) => void
  send: () => void
}
const FORMATS = [{ id: 'reel', label: 'Reels / video' }, { id: 'video_story', label: 'Video hikâye' }] as const
const ROW: Record<Row['state'], [string, Tone]> = { sending: ['Gönderiliyor', 'info'], ok: ['Yayımlandı', 'ok'], failed: ['Hata', 'err'], uncertain: ['Belirsiz', 'warn'] }

export function MediaShareV2({ c }: { c: MediaShareCtl }) {
  const [q, setQ] = useState('')
  const all = c.accounts ?? []
  const list = all.filter((a) => foldTr(`${a.displayName} ${a.username ?? ''} ${PLATFORM_NAME[a.platform]}`).includes(foldTr(q)))
  const names = all.filter((a) => c.sel.includes(a.accountId)).map((a) => `${PLATFORM_NAME[a.platform]} · ${a.displayName}`)
  return (
    <div className="space-y-4">
      <Segmented label="Paylaşım biçimi" options={FORMATS} value={c.format} onChange={c.setFormat} className="flex w-full [&>button]:flex-1 [&>button]:justify-center" />
      {c.accounts === null ? (
        <div aria-busy="true" className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
      ) : !all.length ? (
        <EmptyState compact icon={Users} title="Uygun hesap yok" text="Bu biçimde video paylaşabilecek bağlı hesap bulunamadı." />
      ) : (
        <>
          {all.length > 6 ? <SearchInput value={q} onChange={setQ} placeholder="Hesap ara" label="Hesap ara" /> : null}
          {list.length ? (
            <ul aria-label="Hesaplar" className="st-scroll -mx-2 max-h-[320px] overflow-y-auto">
              {list.map((a) => (
                <li key={a.accountId}>
                  <label className={cn('flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5', a.selectable ? 'cursor-pointer hover:bg-[rgb(var(--color-surface))]' : 'cursor-not-allowed')}>
                    <input type="checkbox" className="st-check" disabled={!a.selectable || c.busy} checked={c.sel.includes(a.accountId)} onChange={() => c.toggle(a.accountId)} />
                    <span className="min-w-0 flex-1">
                      <span className={cn('block truncate text-[14px] font-semibold', !a.selectable && 'text-[rgb(var(--color-muted))]')}>{a.displayName}</span>
                      <span className="st-meta block truncate">{PLATFORM_NAME[a.platform]}{a.username ? ` · @${a.username}` : ''}</span>
                      {a.reason ? <span className="block text-[12px] leading-4 text-[rgb(var(--st-warn))]">{a.reason}</span> : null}
                      {a.selectable && a.matchReason ? <span className="block text-[12px] leading-4 text-[rgb(var(--color-muted))]" title={a.matchReason}>Uygun: {a.matchReason}</span> : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : <EmptyState compact icon={SearchX} title="Sonuç yok" />}
          {c.confirm ? (
            <div role="alertdialog" aria-label="Paylaşım onayı" ref={(el) => el?.scrollIntoView({ block: 'nearest' })} className="space-y-3 rounded-lg border border-[rgb(var(--border-strong))] p-3">
              <p className="st-h3">Bu gerçek bir paylaşımdır</p>
              <p className="text-[13px] leading-5">«{c.name}» ({String(c.seconds).replace('.', ',')} sn) {names.length} hesapta yayımlanacak:</p>
              <ul className="st-scroll max-h-32 list-disc overflow-y-auto pl-5 text-[13px] leading-5">{names.map((n, i) => <li key={i}>{n}</li>)}</ul>
              <div className="flex gap-2">
                <Button onClick={() => c.setConfirm(false)}>Vazgeç</Button>
                <Button variant="primary" icon={Send} className="flex-1" onClick={c.send}>Onayla ve paylaş</Button>
              </div>
            </div>
          ) : (
            <Button variant="primary" icon={Send} busy={c.busy} disabled={!c.sel.length} onClick={() => c.setConfirm(true)} className="w-full">{c.busy ? 'Paylaşılıyor' : c.sel.length ? `${c.sel.length} hesapta paylaş` : 'Hesap seçin'}</Button>
          )}
        </>
      )}
      {c.rows.length ? (
        <ul aria-live="polite" aria-label="Paylaşım sonuçları" className="space-y-3 border-t border-[rgb(var(--border-subtle))] pt-4">
          {c.rows.map((r) => (
            <li key={r.accountId}>
              <span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{r.label}</span><Pill tone={ROW[r.state][1]}>{ROW[r.state][0]}</Pill></span>
              <span className="st-meta block">{r.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
