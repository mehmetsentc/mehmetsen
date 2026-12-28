'use client'

/**
 * MERCEK stüdyosu — eksik görüntüleri hazırlama. Önce tutar gösterilir, onaydan sonra Claude her yere ne çizileceğini planlar;
 * çizim ücretsizdir. Hazırlanamayan yerin nedeni rehberde yazar. Planlar bu tarayıcıda saklanır: aynı yer için yeniden ödenmez.
 */
import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '@/components/admin/mercek/client'
import { errorText } from '@/components/admin/apiMerkezi/client'
import type { EditProject } from '@/lib/edit/editProject'
import type { ClipSlot } from '@/lib/edit/slots'
import { PLAN_BATCH, REAL_ONLY } from '@/lib/mercek/shots'
import type { VisualPlan, VisualSpec } from '@/lib/mercek/visuals'
import { Button, Note, Progress } from '../../ui'

type Estimate = { usd: number; model: string; photos: boolean }
type Plans = Record<string, Omit<VisualPlan, 'key'>>
export type VisualMaker = {
  plans: Plans
  ask: { keys: string[]; estimate: Estimate | null } | null
  /** düğmenin altında önceden gösterilen tutar */
  quote: (Estimate & { n: number }) | null
  want: (keys: string[]) => void
  /** hazırlanıyor: kaçıncı görsel */
  run: { done: number; total: number; keys: string[]; planning: boolean } | null
  /** Tutarı gösterir; planı bilinen yer hemen ve ücretsiz çizilir. */
  open: (keys: string[], again?: boolean) => void
  /** Tutar zaten ekranda: tek tıkla başlar. */
  go: (keys: string[]) => void
  start: () => void
  stop: () => void
  cancel: () => void
}
export const canMake = (s: ClipSlot) => !REAL_ONLY[s.kind]
/** Bu düğmeyle hazırlanmış görsel mi (dosya adı `hazir-…`)? */
export const isMade = (url: string | undefined) => !!url && /\/hazir-[0-9a-f]{16}\.png/.test(url)

const codeOf = (e: unknown) => (e as { code?: string } | null)?.code

export function useVisualMaker(contentId: string | undefined, projectId: string, put: (key: string, project: EditProject, assetId: string, replace: boolean) => void): VisualMaker {
  const store = `mercek-gorsel:${projectId}`
  const [plans, setPlans] = useState<Plans>({})
  const [ask, setAsk] = useState<VisualMaker['ask']>(null)
  const [quote, setQuote] = useState<VisualMaker['quote']>(null)
  const asked = useRef(0)
  const [run, setRun] = useState<VisualMaker['run']>(null)
  const live = useRef({ plans, put, stop: false, on: false, again: false })
  live.current.put = put
  useEffect(() => {
    const l = live.current
    l.stop = false
    try { l.plans = JSON.parse(localStorage.getItem(store) ?? '{}') as Plans } catch { l.plans = {} }
    setPlans(l.plans)
    return () => { l.stop = true }
  }, [store])
  const keep = (next: Plans) => {
    live.current.plans = next
    setPlans(next)
    try { localStorage.setItem(store, JSON.stringify(next)) } catch { /* dolu depolama yalnız yeniden planlamaya yol açar */ }
  }

  const work = async (keys: string[], again: boolean) => {
    const l = live.current
    if (!contentId || l.on) return
    l.on = true
    l.stop = false
    let done = 0
    let made = 0
    let noPhoto = ''
    let failed = ''
    const show = (planning: boolean) => setRun({ done, total: keys.length, keys, planning })
    const draw = async (key: string, spec: VisualSpec) => {
      if (spec.type === 'PHOTO' && noPhoto) return
      try {
        const r = await api<{ project: EditProject; assetId: string }>('POST', `contents/${contentId}/visuals/draw`, { projectId, key, spec })
        l.put(key, r.project, r.assetId, again)
        made++
      } catch (e) {
        if (['FREE_QUOTA', 'PHOTO_OFF'].includes(codeOf(e) ?? '')) noPhoto = errorText(e)
        else failed = errorText(e)
      }
    }
    try {
      for (let i = 0; i < keys.length && !l.stop; i += PLAN_BATCH) {
        const part = keys.slice(i, i + PLAN_BATCH)
        const unknown = part.filter((k) => !l.plans[k])
        if (unknown.length) {
          show(true)
          const r = await api<{ items: VisualPlan[] }>('POST', `contents/${contentId}/visuals/plan`, { projectId, keys: unknown })
          keep({ ...l.plans, ...Object.fromEntries(r.items.map(({ key, ...x }) => [key, x])) })
        }
        for (const k of part) {
          if (l.stop) break
          show(false)
          const spec = l.plans[k]?.spec
          if (spec) await draw(k, spec)
          done++
        }
      }
    } catch (e) {
      failed = errorText(e)
    }
    l.on = false
    setRun(null)
    if (noPhoto) toast(noPhoto, { duration: 9000 })
    if (failed) toast.error(failed, { duration: 9000 })
    if (made) toast.success(made === 1 ? 'Görsel hazırlandı ve yerine kondu' : `${made} görsel hazırlandı ve yerine kondu`)
    else if (!noPhoto && !failed && !l.stop) toast(keys.length === 1 ? 'Bu yer için gerçek görüntü gerekiyor; nedeni rehberde yazıyor.' : 'Kalan yerler gerçek görüntü istiyor; nedenleri rehberde yazıyor.', { duration: 7000 })
  }

  return {
    plans, ask, run, quote,
    want: (keys) => {
      const n = keys.filter((k) => !live.current.plans[k]).length
      if (!contentId || !n || asked.current === n) return
      asked.current = n
      api<Estimate>('GET', `contents/${contentId}/visuals?n=${n}`).then((e) => asked.current === n && setQuote({ ...e, n }), () => { asked.current = 0 })
    },
    go: (keys) => {
      if (live.current.on || !keys.length) return
      live.current.again = false
      void work(keys, false)
    },
    open: (keys, again = false) => {
      if (live.current.on || !keys.length) return
      if (again) {
        // Temsilî sahne aynı tarifle yeniden çizilir; grafik ve harita ancak yeni planla değişir.
        const next = { ...live.current.plans }
        for (const k of keys) if (next[k]?.spec?.type !== 'PHOTO') delete next[k]
        keep(next)
      }
      live.current.again = again
      const unknown = keys.filter((k) => !live.current.plans[k])
      if (!unknown.length) return void work(keys, again)
      setAsk({ keys, estimate: null })
      api<Estimate>('GET', `contents/${contentId}/visuals?n=${unknown.length}`).then(
        (estimate) => setAsk((a) => (a?.keys === keys ? { keys, estimate } : a)),
        (e) => { setAsk(null); toast.error(errorText(e)) },
      )
    },
    start: () => {
      if (!ask) return
      setAsk(null)
      void work(ask.keys, live.current.again)
    },
    stop: () => { live.current.stop = true },
    cancel: () => setAsk(null),
  }
}

/** Düğmenin altındaki tek satır: ne harcanacağı tıklamadan önce bellidir. */
export function quoteText(v: VisualMaker, keys: string[]): string | null {
  const n = keys.filter((k) => !v.plans[k]).length
  if (!n) return 'Ücretsiz: ne çizileceği daha önce planlandı.'
  if (v.quote?.n !== n) return null
  return `En çok ${usd(v.quote.usd)} $ (ne çizileceğini planlayan ${v.quote.model} için); çizim ücretsizdir.${v.quote.photos ? '' : ' Temsilî görsel çizimi bu sunucuda kapalı.'}`
}
const usd = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** Başlamadan önceki tutar ve onay. */
export function MakeAsk({ v }: { v: VisualMaker }) {
  const { ask } = v
  if (!ask) return null
  const e = ask.estimate
  const many = ask.keys.length > 1
  return (
    <Note className="text-[14px]">
      {!e ? 'Tutar hesaplanıyor…' : (
        <>
          <p className="font-semibold">{many ? `${ask.keys.length} yer için görsel hazırlansın mı?` : 'Bu görsel hazırlansın mı?'}</p>
          <p className="mt-1">Tutar en çok {usd(e.usd)} $. Bu, ne çizileceğini planlayan {e.model} içindir; çizim ücretsizdir.</p>
          <p className="mt-1">{e.photos ? 'Gerçek kişi, olay yeri ve belge çizilmez; onları sizden ister.' : 'Temsilî görsel üretimi bu sunucuda açık değil. Yalnız harita, grafik ve zaman çizgisi hazırlanır.'}</p>
          <span className="mt-2.5 flex flex-wrap gap-2"><Button size="sm" variant="primary" icon={Sparkles} onClick={v.start}>Hazırla</Button><Button size="sm" variant="ghost" onClick={v.cancel}>Vazgeç</Button></span>
        </>
      )}
    </Note>
  )
}
export function MakeRun({ v }: { v: VisualMaker }) {
  const r = v.run
  if (!r) return null
  return (
    <div aria-live="polite">
      <p className="mb-1.5 flex justify-between gap-2 text-[13px]"><span>{r.planning ? 'Ne çizileceği planlanıyor' : 'Görseller hazırlanıyor'}</span><span className="tabular-nums">{r.done} / {r.total}</span></p>
      <Progress value={(r.done / r.total) * 100} label="Hazırlanan görseller" />
      <Button size="sm" variant="ghost" className="mt-2" onClick={v.stop}>Durdur</Button>
    </div>
  )
}
