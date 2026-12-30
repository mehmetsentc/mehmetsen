'use client'

/**
 * MERCEK stüdyosu — bütün eksik görüntüleri tek tuşla bulma ve hazırlama. Adı geçen kişinin gerçek fotoğrafı ve yazı kartları ücretsiz bulunur;
 * kalan yerlere ne çizileceğini, tutarı gösterildikten sonra Claude planlar; çizim ücretsizdir. Hiçbir yer boş kalmaz: gerçeği bulunamayan yere yazı kartı konur. Planlar bu tarayıcıda saklanır: aynı yer için yeniden ödenmez.
 */
import { useEffect, useRef, useState } from 'react'
import { Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { api } from '@/components/admin/mercek/client'
import { errorText } from '@/components/admin/apiMerkezi/client'
import type { EditProject } from '@/lib/edit/editProject'
import type { ClipSlot } from '@/lib/edit/slots'
import { isFree, peopleOf } from '@/lib/mercek/findable'
import { PLAN_BATCH } from '@/lib/mercek/shots'
import type { VisualPlan, VisualSpec } from '@/lib/mercek/visuals'
import { Button, Note, Progress } from '../../ui'

type Estimate = { usd: number; model: string; photos: boolean }
type Plans = Record<string, Omit<VisualPlan, 'key'>>
type RunStep = 'photo' | 'plan' | 'draw'
export type VisualMaker = {
  plans: Plans
  ask: { keys: string[]; estimate: Estimate | null } | null
  /** düğmenin altında önceden gösterilen tutar */
  quote: (Estimate & { n: number }) | null
  want: (keys: string[]) => void
  /** hazırlanıyor: kaçıncı görsel */
  run: { done: number; total: number; keys: string[]; step: RunStep } | null
  /** Tutarı gösterir; planı bilinen yer hemen ve ücretsiz çizilir. */
  open: (keys: string[], again?: boolean) => void
  /** Tutar zaten ekranda: tek tıkla başlar. Durdurulmadan bittiyse `true`. */
  go: (keys: string[]) => Promise<boolean>
  start: () => void
  stop: () => void
  cancel: () => void
}
/** Bu düğmeyle hazırlanmış görsel mi (dosya adı `hazir-…`, `sahne-…`, `kisi-…` ya da eski `foto-…`)? */
export const isMade = (url: string | undefined) => !!url && /\/(?:hazir|sahne|kisi|foto)-[0-9a-f]{16}\.png/.test(url)

const REST_MS = 40_000
const rest = (ms: number) => new Promise((ok) => setTimeout(ok, ms))
const codeOf = (e: unknown) => (e as { code?: string } | null)?.code

export function useVisualMaker(contentId: string | undefined, projectId: string, slotOf: (key: string) => ClipSlot | undefined, put: (key: string, project: EditProject, assetId: string, replace: boolean) => void): VisualMaker {
  const store = `mercek-gorsel:${projectId}`
  const [plans, setPlans] = useState<Plans>({})
  const [ask, setAsk] = useState<VisualMaker['ask']>(null)
  const [quote, setQuote] = useState<VisualMaker['quote']>(null)
  const asked = useRef(0)
  const [run, setRun] = useState<VisualMaker['run']>(null)
  const live = useRef({ plans, put, slotOf, stop: false, on: false, again: false })
  live.current.put = put
  live.current.slotOf = slotOf
  const free = (key: string) => { const s = live.current.slotOf(key); return !!s && isFree(s) }
  useEffect(() => {
    const l = live.current
    l.stop = false
    // Eski sürümün «hazırlanamaz» dediği yerler yeniden planlanır.
    try { l.plans = Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(store) ?? '{}') as Plans).filter(([, x]) => x.spec)) } catch { l.plans = {} }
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
    const show = (step: RunStep) => setRun({ done, total: keys.length, keys, step })
    const partial: string[] = []
    // Fotoğraflar önce; yazı kartları zemin olarak temsilî sahneleri kullandığı için en sonda.
    const people = keys.filter((k) => { const s = l.slotOf(k); return !!s && peopleOf(s).length > 0 })
    const words = keys.filter((k) => free(k) && !people.includes(k))
    const paid = keys.filter((k) => !free(k))
    /** Arşiv yanıt vermeyen yerler sona kalır; ikinci turda da yanıt yoksa kişinin adı yazılır. */
    const find = async (list: string[], step: RunStep, turn: 'first' | 'again' | 'card' = 'first'): Promise<string[]> => {
      const busy: string[] = []
      let row = 0
      for (const key of list) {
        if (l.stop) return busy
        // Arşiv sınır koyduysa ilk turda beklenmez, diğer görsellere geçilir; sonraki turlarda ara verilir.
        if (turn === 'first' && row >= 2) { busy.push(key); continue }
        if (turn === 'again' && row) await rest(REST_MS)
        show(step)
        try {
          const r = await api<{ project: EditProject; assetId: string; missing: string[] }>('POST', `contents/${contentId}/visuals/find`, { projectId, key, ...(turn === 'card' ? { cardOnly: true } : {}) })
          l.put(key, r.project, r.assetId, again)
          partial.push(...r.missing)
          made++
          done++
          row = 0
        } catch (e) {
          if (codeOf(e) === 'PHOTO_BUSY' && turn !== 'card') { busy.push(key); row++ }
          else { failed = errorText(e); done++ }
        }
      }
      return busy
    }
    const draw = async (key: string, spec: VisualSpec) => {
      const send = async (x: VisualSpec) => {
        const r = await api<{ project: EditProject; assetId: string }>('POST', `contents/${contentId}/visuals/draw`, { projectId, key, spec: x })
        l.put(key, r.project, r.assetId, again)
        made++
      }
      try {
        if (spec.type !== 'PHOTO' || !noPhoto) return await send(spec)
      } catch (e) {
        if (['FREE_QUOTA', 'PHOTO_OFF'].includes(codeOf(e) ?? '')) noPhoto = errorText(e)
        else if (spec.type !== 'PHOTO') { failed = errorText(e); return }
      }
      // Sahne çizilemedi: yer boş kalmasın diye bölümün adı yazı kartı olur; elle hazırlanan görsel ise olduğu gibi kalır.
      const part = l.slotOf(key)?.part.slice(0, 90)
      if (part && !again) await send({ type: 'WORDS', lines: [part] }).catch((e) => { failed = errorText(e) })
    }
    try {
      const later = await find(people, 'photo')
      for (let i = 0; i < paid.length && !l.stop; i += PLAN_BATCH) {
        const part = paid.slice(i, i + PLAN_BATCH)
        const unknown = part.filter((k) => !l.plans[k])
        if (unknown.length) {
          show('plan')
          const r = await api<{ items: VisualPlan[] }>('POST', `contents/${contentId}/visuals/plan`, { projectId, keys: unknown })
          keep({ ...l.plans, ...Object.fromEntries(r.items.map(({ key, ...x }) => [key, x])) })
        }
        for (const k of part) {
          if (l.stop) break
          show('draw')
          const spec = l.plans[k]?.spec
          if (spec) await draw(k, spec)
          done++
        }
      }
      await find(words, 'draw')
      let still = later
      for (let n = 0; n < 4 && still.length && !l.stop; n++) still = await find(still, 'photo', 'again')
      await find(still, 'photo', 'card')
    } catch (e) {
      failed = errorText(e)
    }
    l.on = false
    setRun(null)
    if (noPhoto) toast(noPhoto, { duration: 9000 })
    const names = [...new Set(partial)]
    if (names.length) toast(`Fotoğrafı bulunamadı, adı yazıldı: ${names.join(', ')}. Elinizde varsa «Dosyamdan ekle» ile değiştirin.`, { duration: 12_000 })
    if (failed) toast.error(failed, { duration: 9000 })
    if (made) toast.success(made === 1 ? 'Görsel hazırlandı ve yerine kondu' : `${made} görsel hazırlandı ve yerine kondu`)
  }

  return {
    plans, ask, run, quote,
    want: (keys) => {
      const n = keys.filter((k) => !free(k) && !live.current.plans[k]).length
      if (!contentId || !n || asked.current === n) return
      asked.current = n
      api<Estimate>('GET', `contents/${contentId}/visuals?n=${n}`).then((e) => asked.current === n && setQuote({ ...e, n }), () => { asked.current = 0 })
    },
    go: async (keys) => {
      if (live.current.on) return false
      live.current.again = false
      if (keys.length) await work(keys, false)
      return !live.current.stop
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
      const unknown = keys.filter((k) => !free(k) && !live.current.plans[k])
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
export function quoteText(v: VisualMaker, slots: ClipSlot[]): string | null {
  const n = slots.filter((s) => !isFree(s) && !v.plans[s.key]).length
  if (!n) return 'Ücretsiz.'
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
          <p className="mt-1">{e.photos ? 'Gerçek kişi, olay yeri ve belge çizilmez; yerine yazı kartı konur.' : 'Temsilî görsel üretimi bu sunucuda açık değil. Yalnız harita, grafik ve zaman çizgisi hazırlanır.'}</p>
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
      <p className="mb-1.5 flex justify-between gap-2 text-[13px]"><span>{{ photo: 'Gerçek fotoğraflar aranıyor', plan: 'Ne çizileceği planlanıyor', draw: 'Görseller hazırlanıyor' }[r.step]}</span><span className="tabular-nums">{r.done} / {r.total}</span></p>
      <Progress value={(r.done / r.total) * 100} label="Hazırlanan görseller" />
      <Button size="sm" variant="ghost" className="mt-2" onClick={v.stop}>Durdur</Button>
    </div>
  )
}
