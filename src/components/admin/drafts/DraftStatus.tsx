'use client'

import type { SaverState } from '@/lib/drafts/draftSaver'
import { cn } from '@/lib/utils'

/** Başlıktaki kısa kayıt durumu. */
export function DraftStatusText({ state, className }: { state: SaverState; className?: string }) {
  const bad = state.status === 'error' || state.status === 'conflict'
  const text = {
    saved: state.created ? 'Kaydedildi' : 'Yeni taslak',
    dirty: 'Değişiklik var',
    saving: 'Kaydediliyor…',
    error: 'Kaydedilemedi',
    conflict: 'Çakışma var',
  }[state.status]
  return (
    <span role="status" title={state.error ?? (state.created ? '' : 'İlk medya ya da metin eklenince kaydedilir')} className={cn('whitespace-nowrap', bad ? 'font-semibold text-red-700 dark:text-red-400' : 'text-[rgb(var(--color-muted))]', className)}>
      {text}
    </span>
  )
}

/** Kayıt hatası ve çakışma şeridi: kullanıcı ne olduğunu görür ve seçer. Sorun yoksa hiçbir şey çizmez. */
export function DraftNotice(props: { state: SaverState; leaving: boolean; onRetry: () => void; onKeepMine: () => void; onLoadOther: () => void; onLeave: () => void }) {
  const { state, leaving } = props
  if (state.status !== 'conflict' && state.status !== 'error') return null
  const btn = 'inline-flex min-h-9 items-center rounded-lg border px-3 text-[13px] font-semibold'
  const plain = cn(btn, 'border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] text-[rgb(var(--color-text))]')
  const main = cn(btn, 'border-red-700 bg-red-700 text-white')
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 border border-red-300 bg-red-50 px-3 py-2 text-[13px] text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100">
      <p className="min-w-[220px] flex-1">
        {state.status === 'conflict' ? (
          <>
            <b>Bu proje başka bir pencerede değiştirildi.</b> Değişiklikleriniz henüz kaydedilmedi; nasıl devam edileceğini seçin.
          </>
        ) : (
          <>
            <b>Değişiklikler kaydedilemedi.</b> {state.error ? `${state.error.replace(/[.\s]+$/, '')}. ` : ''}Yazdıklarınız bu pencerede duruyor.
          </>
        )}
      </p>
      {state.status === 'conflict' ? (
        <>
          <button type="button" className={main} title="Yalnız burada değiştirdiğiniz alanlar yazılır; diğerleri öbür pencereden kalır" onClick={props.onKeepMine}>
            Değişikliklerimi uygula
          </button>
          <button type="button" className={plain} onClick={props.onLoadOther}>
            Vazgeç, diğer sürümü aç
          </button>
        </>
      ) : (
        <button type="button" className={main} onClick={props.onRetry}>
          Tekrar dene
        </button>
      )}
      {leaving ? (
        <button type="button" className={plain} onClick={props.onLeave}>
          Kaydetmeden çık
        </button>
      ) : null}
    </div>
  )
}
