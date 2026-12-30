'use client'

/**
 * Bir TikTok hesabı için paylaşım seçimleri (TikTok içerik paylaşım kuralları):
 *   - hesap bilgisi panel her açıldığında yeniden okunur; videonun gideceği ad gösterilir
 *   - gizlilik yalnız hesabın izin verdiği seçeneklerden, varsayılansız seçilir
 *   - yorum / Duet / Stitch kapalı gelir; TikTok'ta kapatılmışsa seçilemez
 *   - ticari içerik bildirimi, müzik kullanım onayı ve video önizlemesi
 * Sunucu aynı seçimleri yayın anında güncel hesap bilgisiyle yeniden denetler.
 */
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { EMPTY_TIKTOK_CHOICES, TIKTOK_BRANDED_URL, TIKTOK_MUSIC_URL, TIKTOK_PRIVACY_LABEL, tiktokChoicesProblem, type TikTokChoices, type TikTokCreatorInfo, type TikTokPrivacyLevel } from '@/lib/social/studio/tiktokOptions'
import type { PublicMedia } from '@/lib/social/studio/media'
import type { StudioAccount } from '@/lib/social/studio/view'
import { useWorkspace } from './StudioProvider'
import { btn, input, Loading, Notice, ProviderMark } from './ui'

const muted = 'text-xs text-[rgb(var(--text-secondary))]'

export function TikTokOptions({ account, video, value, onChange }: { account: StudioAccount; video: PublicMedia | null; value: TikTokChoices | undefined; onChange(next: TikTokChoices): void }) {
  const { ws, call } = useWorkspace()
  const [info, setInfo] = useState<TikTokCreatorInfo | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [preview, setPreview] = useState<string | null>(null)
  const [seconds, setSeconds] = useState<number | null>(null)
  const c = value ?? EMPTY_TIKTOK_CHOICES
  const set = (patch: Partial<TikTokChoices>) => onChange({ ...c, ...patch })

  useEffect(() => {
    let off = false
    setInfo(null)
    setError(null)
    void call<{ info: TikTokCreatorInfo }>(`/accounts/${encodeURIComponent(account.id)}/tiktok`, { method: 'POST' }).then((r) => {
      if (off) return
      if (r.ok) setInfo(r.data.info)
      else setError(r.error)
    })
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.id, account.id, attempt])

  const videoId = video?.id ?? null
  useEffect(() => {
    let off = false
    setPreview(null)
    setSeconds(null)
    if (videoId) void call<{ url: string }>(`/media/${encodeURIComponent(videoId)}`).then((r) => void (!off && r.ok && setPreview(r.data.url)))
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.id, videoId])

  // Hesabın artık izin vermediği eski seçim sessizce taşınmaz.
  useEffect(() => {
    if (!info || !value) return
    const patch: Partial<TikTokChoices> = {
      ...(value.privacyLevel && !info.privacyLevelOptions.includes(value.privacyLevel) ? { privacyLevel: null } : {}),
      ...(value.allowComment && info.commentDisabled ? { allowComment: false } : {}),
      ...(value.allowDuet && info.duetDisabled ? { allowDuet: false } : {}),
      ...(value.allowStitch && info.stitchDisabled ? { allowStitch: false } : {}),
    }
    if (Object.keys(patch).length) onChange({ ...value, ...patch })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info])

  const max = info?.maxVideoPostDurationSec ?? null
  const tooLong = max !== null && seconds !== null && seconds > max
  const missing = !video ? 'TikTok için medya bölümünden bir video seçin' : tooLong ? `Video ${Math.round(seconds!)} sn; bu hesap en çok ${max} sn kabul ediyor` : tiktokChoicesProblem(value)

  return (
    <section aria-label={`${account.displayName} TikTok ayarları`} className="mt-3 rounded-[10px] border border-[rgb(var(--color-border))] p-4 text-sm">
      <div className="flex items-center gap-3">
        <ProviderMark id="tiktok" />
        <p className="min-w-0 flex-1">
          TikTok’ta gideceği hesap: <b>{info?.nickname ?? account.displayName}</b>
          {info?.username ? <span className={muted}> (@{info.username})</span> : null}
        </p>
      </div>
      {!info && !error ? <Loading label="TikTok hesap bilgisi alınıyor" /> : null}
      {error ? (
        <div className="mt-3">
          <Notice tone="bad">{error}</Notice>
          <button type="button" className={btn} onClick={() => setAttempt((n) => n + 1)}>Yeniden dene</button>
        </div>
      ) : null}
      {info ? (
        <div className="mt-3 grid gap-4">
          {preview ? <video src={preview} controls playsInline onLoadedMetadata={(e) => setSeconds(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : null)} className="max-h-64 rounded-lg bg-black" aria-label="Video önizleme" /> : null}
          <label className="block font-semibold">
            Videoyu kimler görebilir?
            <select className={cn(input, 'mt-1 font-normal')} value={c.privacyLevel ?? ''} onChange={(e) => set({ privacyLevel: (e.target.value || null) as TikTokPrivacyLevel | null })}>
              <option value="">Seçin</option>
              {info.privacyLevelOptions.map((p) => {
                const blocked = p === 'SELF_ONLY' && c.brandedContent
                return <option key={p} value={p} disabled={blocked}>{TIKTOK_PRIVACY_LABEL[p]}{blocked ? ' (markalı içerik gizli olamaz)' : ''}</option>
              })}
            </select>
          </label>
          <fieldset>
            <legend className="font-semibold">Etkileşim izinleri</legend>
            {([
              ['Yoruma izin ver', 'allowComment', info.commentDisabled],
              ['Duet’e izin ver', 'allowDuet', info.duetDisabled],
              ['Stitch’e izin ver', 'allowStitch', info.stitchDisabled],
            ] as const).map(([label, key, disabled]) => (
              <label key={key} className={cn('flex min-h-10 items-center gap-3', disabled && 'opacity-50')}>
                <input type="checkbox" className="h-4 w-4" checked={c[key] && !disabled} disabled={disabled} onChange={(e) => set({ [key]: e.target.checked })} />
                {label}{disabled ? <span className={muted}>(TikTok ayarlarında kapalı)</span> : null}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend className="font-semibold">Ticari içerik</legend>
            <label className="flex min-h-10 items-center gap-3">
              <input type="checkbox" className="h-4 w-4" checked={c.commercial} onChange={(e) => set(e.target.checked ? { commercial: true } : { commercial: false, yourBrand: false, brandedContent: false })} />
              Video bir markayı, ürünü ya da hizmeti tanıtıyor
            </label>
            {c.commercial ? (
              <div className="grid gap-2 pl-7">
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={c.yourBrand} onChange={(e) => set({ yourBrand: e.target.checked })} />
                  <span>Kendi markanız<span className={cn(muted, 'block')}>Video «Tanıtım içeriği» olarak etiketlenir.</span></span>
                </label>
                <label className="flex items-start gap-3">
                  <input type="checkbox" className="mt-0.5 h-4 w-4" checked={c.brandedContent} onChange={(e) => set({ brandedContent: e.target.checked, ...(e.target.checked && c.privacyLevel === 'SELF_ONLY' ? { privacyLevel: null } : {}) })} />
                  <span>Markalı içerik<span className={cn(muted, 'block')}>Video «Ücretli iş birliği» olarak etiketlenir.</span></span>
                </label>
              </div>
            ) : null}
          </fieldset>
          <label className="flex min-h-10 items-center gap-3">
            <input type="checkbox" className="h-4 w-4" checked={c.aiGenerated} onChange={(e) => set({ aiGenerated: e.target.checked })} />
            Videoda yapay zekâ ile üretilmiş görüntü ya da ses var
          </label>
          <label className="flex items-start gap-3">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={c.consent} onChange={(e) => set({ consent: e.target.checked })} />
            <TikTokDeclaration branded={c.brandedContent} />
          </label>
          <p className={muted}>TikTok, gönderilen videoyu birkaç dakika işleyebilir.</p>
        </div>
      ) : null}
      {missing ? <p className="mt-3 text-xs font-semibold text-amber-900 dark:text-amber-300">{missing}. Taslak kaydedilir ama yayınlanamaz.</p> : null}
    </section>
  )
}

/** TikTok'un yayın düğmesinin yanında istediği beyan. */
export function TikTokDeclaration({ branded }: { branded: boolean }) {
  return (
    <span>
      Paylaşarak TikTok’un{' '}
      {branded ? <><a href={TIKTOK_BRANDED_URL} target="_blank" rel="noopener noreferrer" className="underline">Markalı İçerik Politikası</a> ve{' '}</> : null}
      <a href={TIKTOK_MUSIC_URL} target="_blank" rel="noopener noreferrer" className="underline">Müzik Kullanım Onayı</a>’nı kabul ediyorum.
    </span>
  )
}
