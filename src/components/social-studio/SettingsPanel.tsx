'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { useResource, useStudio, useWorkspace } from './StudioProvider'
import { TIMEZONE_OPTIONS } from '@/lib/social/studio/time'
import { btnPrimary, card, fmtDate, input, Loading, Notice, PageHead } from './ui'

type Settings = { aiMessageProcessing: boolean; allowSupportAccess: boolean; inviteDomain: string | null; requirePublishApproval: boolean; timezone: string }
type Detail = { workspace: { name: string; settings: Settings } }
type Entry = { id?: string; action: string; createdAt: number; targetType?: string }

const ACTION: Record<string, string> = {
  'account.disconnect': 'Hesap bağlantısı kaldırıldı',
  'content.create': 'Taslak oluşturuldu',
  'content.update': 'Taslak düzenlendi',
  'content.submit': 'İçerik onaya gönderildi',
  'content.approve': 'İçerik onaylandı',
  'content.reject': 'İçerik reddedildi',
  'content.test_publish': 'Deneme yayını yapıldı',
  'content.publish': 'Yayın istendi',
  'content.schedule': 'Yayın zamanlandı',
  'content.publish_cancel': 'Yayın iptal edildi',
  'content.publish_result': 'Yayın sonuçlandı',
  'content.publish_check': 'Yayın sonucu denetlendi',
  'content.post_edit': 'Yayındaki gönderi düzenlendi',
  'content.post_remove': 'Yayındaki gönderi silindi',
  'media.upload': 'Dosya yüklendi',
  'media.delete': 'Dosya silindi',
}

export function SettingsPanel() {
  const { can, call } = useWorkspace()
  const { refresh, workspace } = useStudio()
  const d = useResource<Detail>('')
  const audit = useResource<{ entries: Entry[] }>(can('audit:view') ? '/audit' : null)
  const [name, setName] = useState('')
  const [domain, setDomain] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  const s = d.data?.workspace.settings
  useEffect(() => {
    if (!d.data) return
    setName(d.data.workspace.name)
    setDomain(d.data.workspace.settings.inviteDomain ?? '')
  }, [d.data])

  async function send(path: string, body: Record<string, unknown>, done: string) {
    setBusy(true)
    const r = await call(path, { method: 'PATCH', body })
    setBusy(false)
    setNotice(r.ok ? { ok: true, text: done } : { ok: false, text: r.error })
    d.reload()
    return r.ok
  }
  const toggles: Array<{ key: keyof Settings; label: string; help: string; allowed: boolean }> = [
    { key: 'requirePublishApproval', label: 'Yayından önce onay iste', help: 'Onaylayıcı onaylamadan deneme yayını ve yayın yapılmaz.', allowed: can('workspace:settings') },
    { key: 'allowSupportAccess', label: 'Süreli destek erişimine izin ver', help: 'Kapalıyken NaHaber ekibi destek erişimi isteyemez. Açıkken her istek ayrıca onayınızı bekler.', allowed: can('workspace:settings') },
    { key: 'aiMessageProcessing', label: 'Yapay zekâ mesajlarınızı işlesin', help: 'Yalnız çalışma alanı sahibi açabilir. Kapalıyken mesaj içeriği yapay zekâ sağlayıcısına gönderilmez.', allowed: can('ai:policy') },
  ]

  return (
    <>
      <PageHead title="Ayarlar">Çalışma alanının adı, güvenlik tercihleri ve denetim kaydı.</PageHead>
      {notice ? <Notice tone={notice.ok ? 'ok' : 'bad'} onClose={() => setNotice(null)}>{notice.text}</Notice> : null}
      {d.error ? <Notice tone="bad">{d.error}</Notice> : null}
      {d.loading ? <Loading /> : null}
      {s ? (
        <div className="grid gap-4">
          <form className={cn(card, 'p-5')} onSubmit={(e) => { e.preventDefault(); void send('', { name }, 'Ad kaydedildi.').then((ok) => (ok ? refresh(workspace?.id) : undefined)) }}>
            <label className="text-sm font-semibold">
              Çalışma alanı adı
              <input className={cn(input, 'mt-1.5 max-w-md font-normal')} value={name} disabled={!can('workspace:manage')} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </label>
            {can('workspace:manage') ? <button className={cn(btnPrimary, 'mt-3')} disabled={busy || !name.trim()}>Adı kaydet</button> : null}
          </form>
          <section className={cn(card, 'divide-y divide-[rgb(var(--color-border))] px-5')}>
            {toggles.map((t) => (
              <label key={t.key} className="flex items-start gap-3 py-4 text-sm">
                <input type="checkbox" className="mt-0.5 h-5 w-5" checked={!!s[t.key]} disabled={busy || !t.allowed} onChange={(e) => void send('/settings', { [t.key]: e.target.checked }, 'Ayar kaydedildi.')} />
                <span>
                  <span className="block font-semibold">{t.label}</span>
                  <span className="block max-w-[65ch] text-[rgb(var(--text-secondary))]">{t.help}</span>
                </span>
              </label>
            ))}
            <div className="py-4">
              <label className="text-sm font-semibold">
                Saat dilimi
                <select className={cn(input, 'mt-1.5 max-w-md font-normal')} value={s.timezone} disabled={busy || !can('workspace:settings')} onChange={(e) => void send('/settings', { timezone: e.target.value }, 'Saat dilimi kaydedildi.').then((ok) => (ok ? refresh(workspace?.id) : undefined))}>
                  {[...new Set([s.timezone, ...TIMEZONE_OPTIONS])].map((z) => <option key={z} value={z}>{z.replace('_', ' ')}</option>)}
                </select>
              </label>
              <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">Yayın saatleri bu dilimde yazılır ve gösterilir. Daha önce zamanlanan yayınların anı değişmez.</p>
            </div>
            <form className="py-4" onSubmit={(e) => { e.preventDefault(); void send('/settings', { inviteDomain: domain.trim() || null }, 'Davet alan adı kaydedildi.') }}>
              <label className="text-sm font-semibold">
                Davet alan adı
                <input className={cn(input, 'mt-1.5 max-w-md font-normal')} placeholder="ornek.com" value={domain} disabled={!can('workspace:settings')} onChange={(e) => setDomain(e.target.value)} />
              </label>
              <p className="mt-1 text-sm text-[rgb(var(--text-secondary))]">Doluysa yalnız bu alan adındaki e-postalar davet edilebilir.</p>
              {can('workspace:settings') ? <button className={cn(btnPrimary, 'mt-3')} disabled={busy}>Alan adını kaydet</button> : null}
            </form>
          </section>
        </div>
      ) : null}
      {audit.data ? (
        <section className="mt-8">
          <h2 className="font-bold">Denetim kaydı</h2>
          <ul className={cn(card, 'mt-3 max-h-[420px] divide-y divide-[rgb(var(--color-border))] overflow-y-auto')}>
            {audit.data.entries.length === 0 ? <li className="px-4 py-3 text-sm">Henüz kayıt yok.</li> : null}
            {audit.data.entries.map((e, i) => (
              <li key={e.id ?? i} className="flex flex-wrap justify-between gap-2 px-4 py-2.5 text-sm">
                <span>{ACTION[e.action] ?? <span className="font-mono text-xs">{e.action}</span>}</span>
                <span className="text-[rgb(var(--text-secondary))]">{fmtDate(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  )
}
