'use client'

import { useState } from 'react'
import { AdminOsEmptyState } from '@/components/admin/os/AdminOsPageShell'
import { api, date, L, useApi } from './client'
import type { Credential, NameRef, Version } from './types'
import { Badge, Btn, Card, Check, Confirm, F, FIELD, Load, Modal, Sel, Table, useAction } from './ui'

type Data = { credentials: Array<Credential & { versions: Version[] }>; accounts: Array<{ id: string; label: string; providerId: string; environment: string }>; providers: Array<NameRef & { canVerify: boolean }> }

/** Yalnız yazılır alan: değer state'te kısa süre durur, gönderilince silinir; hiçbir yerde geri gösterilmez. */
export function SecretInput({ value, onChange, optional, providerId }: { value: string; onChange: (v: string) => void; optional?: boolean; providerId?: string }) {
  return <F label="API anahtarı" hint={providerId === 'aws-polly' ? 'Tek satır: Access Key ID, iki nokta, Secret Access Key. Kaydedildikten sonra görüntülenemez.' : 'Kaydedildikten sonra görüntülenemez ve kopyalanamaz.'}><input required={!optional} minLength={8} type="password" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" className={FIELD} value={value} onChange={(e) => onChange(e.target.value)} /></F>
}

export function Kasa() {
  const q = useApi<Data>('credentials')
  const [dialog, setDialog] = useState<{ kind: 'new' } | { kind: 'rotate' | 'revoke' | 'retire' | 'force'; c: Credential & { versions: Version[] }; v?: Version } | null>(null)
  const { busy, act } = useAction()
  const run = (f: () => Promise<unknown>, msg: string) => act(f, msg).then(() => q.reload())
  return (
    <div className="space-y-4">
      <Card title="Kasa nasıl çalışır" right={<Btn kind="primary" disabled={!q.data?.accounts.length} onClick={() => setDialog({ kind: 'new' })}>Anahtar ekle</Btn>}>
        <p className="text-sm text-[rgb(var(--color-muted))]">Anahtarlar şifreli saklanır, ana şifreleme anahtarı veritabanında değildir. Değiştirme sırası: yeni sürümü ekle → test et → etkinleştir → eskisini sil. Bu sırada çalışan anahtar kesilmez.</p>
      </Card>
      <Load q={q}>{() => {
        const d = q.data!
        if (!d.accounts.length) return <AdminOsEmptyState title="Önce hesap ekleyin" description="Anahtar bir sağlayıcı hesabına bağlanır. «API Sağlayıcıları» bölümünden hesap oluşturun." />
        if (!d.credentials.length) return <AdminOsEmptyState title="Kasada anahtar yok" description="Eklediğiniz anahtar test edilip etkinleştirilene kadar kullanılmaz." />
        return d.credentials.map((c) => {
          const a = d.accounts.find((x) => x.id === c.accountId)
          const p = d.providers.find((x) => x.id === a?.providerId)
          const soon = c.expiresAt && Date.parse(c.expiresAt) - Date.now() < 14 * 86_400_000
          return (
            <Card key={c.id} title={`${p?.name ?? '—'} · ${c.label}`} hint={`${a?.label ?? ''} · ${L(c.environment)}${c.purpose ? ` · ${c.purpose}` : ''}`} right={c.status === 'REVOKED' ? <Badge s="REVOKED" /> : <><Badge s={c.status} /><Btn onClick={() => setDialog({ kind: 'rotate', c })}>Yeni sürüm</Btn><Btn kind="danger" onClick={() => setDialog({ kind: 'revoke', c })}>İptal et</Btn></>}>
              <dl className="mb-3 grid gap-1 text-xs text-[rgb(var(--color-muted))] sm:grid-cols-3"><div>Son kullanım: {date(c.lastUsedAt)}</div><div className={soon ? 'text-amber-600' : undefined}>Son geçerlilik: {date(c.expiresAt)}</div><div>Kapsam: {c.scopes.join(', ') || 'Belirtilmedi'}</div></dl>
              <Table head={['Sürüm', 'Durum', 'İpucu', 'Parmak izi', 'Oluşturma', 'Test', '']} empty="Sürüm yok.">
                {c.versions.map((v) => (
                  <tr key={v.id}><td>v{v.version}</td><td><Badge s={v.state} /></td><td className="font-mono text-xs">{v.maskedHint}</td><td className="font-mono text-xs">{v.fingerprint.slice(0, 12)}</td><td>{date(v.createdAt)}</td><td>{v.verifyStatus ? <Badge s={v.verifyStatus} /> : 'Yapılmadı'}</td>
                    <td><div className="flex flex-wrap gap-2">
                      {c.status !== 'REVOKED' && ['STAGED', 'ACTIVE'].includes(v.state) && p?.canVerify ? <Btn busy={busy} onClick={() => void run(async () => { const r = await api<{ result: { status: string } }>('POST', 'tests/check', { kind: 'connection', accountId: c.accountId, credentialId: c.id, versionId: v.id }); if (r.result.status !== 'OK') throw new Error(`Test sonucu: ${L(r.result.status)}`) }, 'Anahtar çalışıyor')}>Test et</Btn> : null}
                      {v.state === 'STAGED' ? <Btn kind="primary" busy={busy} onClick={() => (v.verifyStatus === 'OK' ? void run(() => api('POST', `credentials/${c.id}/activate`, { versionId: v.id }), 'Sürüm etkin') : setDialog({ kind: 'force', c, v }))}>Etkinleştir</Btn> : null}
                      {v.state === 'RETIRED' ? <Btn kind="danger" onClick={() => setDialog({ kind: 'retire', c })}>Eskiyi sil</Btn> : null}
                    </div></td></tr>
                ))}
              </Table>
            </Card>
          )
        })
      }}</Load>
      {dialog?.kind === 'new' && q.data ? <YeniAnahtar d={q.data} onClose={() => setDialog(null)} done={q.reload} /> : null}
      {dialog?.kind === 'rotate' ? <YeniSurum c={dialog.c} providerId={q.data?.accounts.find((x) => x.id === dialog.c.accountId)?.providerId} onClose={() => setDialog(null)} done={q.reload} /> : null}
      {dialog?.kind === 'force' ? <Confirm title="Doğrulanmamış anahtarı etkinleştir" action="Yine de etkinleştir" onClose={() => setDialog(null)} text="Bağlantı testi başarılı olmadı veya bu sağlayıcı test sunmuyor. Etkinleştirme işlem geçmişine «doğrulanmamış» olarak yazılır." run={async () => { await api('POST', `credentials/${dialog.c.id}/activate`, { versionId: dialog.v!.id, acceptUnverified: true }); await q.reload() }} /> : null}
      {dialog?.kind === 'retire' ? <Confirm title="Eski sürümleri sil" action="Kalıcı sil" onClose={() => setDialog(null)} text="Emekli sürümlerin şifreli değeri kalıcı silinir, geri dönülemez. Sağlayıcının panelinden de eski anahtarı iptal edin." run={async () => { await api('POST', `credentials/${dialog.c.id}/retire-old`, {}); await q.reload() }} /> : null}
      {dialog?.kind === 'revoke' ? <Confirm title="Anahtarı iptal et" action="İptal et" onClose={() => setDialog(null)} text={`«${dialog.c.label}» hemen durur ve bütün sürümleri kalıcı silinir. Bu anahtarı kullanan istekler reddedilir. Sağlayıcının panelinden de iptal edin.`} run={async () => { await api('POST', `credentials/${dialog.c.id}/revoke`, {}); await q.reload() }} /> : null}
    </div>
  )
}

function YeniAnahtar({ d, onClose, done }: { d: Data; onClose: () => void; done: () => Promise<void> }) {
  const [v, setV] = useState({ accountId: d.accounts[0]?.id ?? '', label: '', purpose: '', expiresAt: '', scopes: '' })
  const [secret, setSecret] = useState('')
  const { busy, act } = useAction()
  return (
    <Modal title="Anahtar ekle" onClose={onClose}>
      <form autoComplete="off" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(async () => {
        const r = await api<{ duplicateOf: string | null }>('POST', 'credentials', { accountId: v.accountId, label: v.label, purpose: v.purpose || null, scopes: v.scopes.split(',').map((x) => x.trim()).filter(Boolean), expiresAt: v.expiresAt ? new Date(v.expiresAt).toISOString() : null, secret })
        setSecret('')
        await done()
        onClose()
        if (r.duplicateOf) throw new Error('Anahtar kaydedildi; ancak aynı anahtar kasada zaten var.')
      }, 'Anahtar kasaya kaydedildi. Test edip etkinleştirin.') }}>
        <F label="Hesap"><Sel value={v.accountId} onChange={(accountId) => setV({ ...v, accountId })} options={d.accounts.map((a) => [a.id, `${d.providers.find((p) => p.id === a.providerId)?.name} · ${a.label} · ${L(a.environment)}`] as const)} /></F>
        <F label="Etiket"><input required maxLength={120} className={FIELD} value={v.label} onChange={(e) => setV({ ...v, label: e.target.value })} /></F>
        <SecretInput value={secret} onChange={setSecret} providerId={d.accounts.find((x) => x.id === v.accountId)?.providerId} />
        <F label="Kullanım amacı"><input className={FIELD} value={v.purpose} onChange={(e) => setV({ ...v, purpose: e.target.value })} /></F>
        <F label="Yetki kapsamı" hint="Virgülle ayırın"><input className={FIELD} value={v.scopes} onChange={(e) => setV({ ...v, scopes: e.target.value })} /></F>
        <F label="Son geçerlilik"><input type="date" className={FIELD} value={v.expiresAt} onChange={(e) => setV({ ...v, expiresAt: e.target.value })} /></F>
        <Btn type="submit" kind="primary" busy={busy}>Kasaya kaydet</Btn>
      </form>
    </Modal>
  )
}
function YeniSurum({ c, providerId, onClose, done }: { c: Credential; providerId?: string; onClose: () => void; done: () => Promise<void> }) {
  const [secret, setSecret] = useState('')
  const [ok, setOk] = useState(false)
  const { busy, act } = useAction()
  return (
    <Modal title={`${c.label} — yeni sürüm`} onClose={onClose}>
      <form autoComplete="off" className="space-y-3" onSubmit={(e) => { e.preventDefault(); void act(() => api('POST', `credentials/${c.id}/versions`, { secret }), 'Yeni sürüm hazırlandı. Test edip etkinleştirin.').then(async (r) => { if (r) { setSecret(''); await done(); onClose() } }) }}>
        <SecretInput value={secret} onChange={setSecret} providerId={providerId} />
        <Check checked={ok} onChange={setOk}>Eski anahtarı, yenisi etkinleşene kadar sağlayıcıda iptal etmeyeceğim</Check>
        <Btn type="submit" kind="primary" busy={busy} disabled={!ok}>Hazırla</Btn>
      </form>
    </Modal>
  )
}
