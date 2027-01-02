'use client'

/** Analiz ve raporlama (telefon): dört ana sayı ve rapor satırları. Toplanmayan değer 0 değil «—» ve nedeni yazılır. */
import { useEffect, useState } from 'react'
import { Activity, BarChart3, Cpu, Newspaper, Send } from 'lucide-react'
import { MAX_CUSTOM_DAYS, customDates } from '@/lib/analytics/customRange'
import { auth } from '@/lib/firebase/auth'
import { addTurkeyDays, turkeyYmdNow } from '@/lib/turkeyCalendar'
import { cn } from '@/lib/utils'
import { M_CARD, M_SECONDARY, MInfo, MRow, MSection, mChip } from './mobileUi'

type Data = { totalViews: number; uniqueVisitors: number; sessions: number; totalUsers: number; totalPosts: number; topPosts: Array<{ id: string; title: string; views: number }> }
const PERIODS = [['today', 'Bugün'], ['7d', '7 gün'], ['30d', '30 gün'], ['custom', 'Özel']] as const
const FIELD = 'h-12 w-full min-w-0 rounded-[10px] border border-[rgb(var(--color-border))] bg-[rgb(var(--color-card))] px-3 text-[16px]'

export function MobileAnalytics() {
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>('7d')
  const [data, setData] = useState<Data | null | 'hata'>(null)
  const [n, setN] = useState(0)
  const today = turkeyYmdNow()
  const [from, setFrom] = useState(() => addTurkeyDays(today, -13))
  const [to, setTo] = useState(today)
  const [pending, setPending] = useState<number | null>(null)
  const rangeOk = period !== 'custom' || !!customDates(from, to, today)
  const query = period === 'custom' ? `from=${from}&to=${to}` : `period=${period}`
  useEffect(() => {
    let alive = true
    void import('@/services/adminNewsService').then((m) => m.countVisiblePendingApprovals()).then((v) => { if (alive) setPending(v ?? null) }, () => undefined)
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    if (!rangeOk) return
    let alive = true
    setData(null)
    void (async () => {
      try {
        const token = (await auth.currentUser?.getIdToken()) ?? ''
        const res = await fetch(`/api/admin/analytics?${query}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const d = (await res.json()) as Data
        if (alive) setData(d)
      } catch {
        if (alive) setData('hata')
      }
    })()
    return () => {
      alive = false
    }
  }, [query, rangeOk, n])
  const d = data && data !== 'hata' ? data : null
  // Ziyaret toplama maliyet nedeniyle kapalı olduğunda üç sayı da sıfır gelir; bu «hiç ziyaret yok» demek değildir
  const paused = !!d && !d.totalViews && !d.uniqueVisitors && !d.sessions
  const num = (v: number | undefined, off = false) => (v == null || off ? '—' : v.toLocaleString('tr-TR'))
  return (
    <div className="mx-auto w-full max-w-2xl space-y-5 p-4">
      <div role="group" aria-label="Dönem" className="flex gap-2 overflow-x-auto">{PERIODS.map(([id, l]) => <button key={id} type="button" aria-pressed={period === id} onClick={() => setPeriod(id)} className={mChip(period === id)}>{l}</button>)}</div>
      {period === 'custom' ? (
        <div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="min-w-0 text-[14px] font-medium">Başlangıç<input type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} className={cn(FIELD, 'mt-1')} /></label>
            <label className="min-w-0 text-[14px] font-medium">Bitiş<input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className={cn(FIELD, 'mt-1')} /></label>
          </div>
          {rangeOk ? null : <p role="alert" className="mt-2 text-[14px] text-amber-700 dark:text-amber-300">Başlangıç bitişten önce, bitiş en geç bugün olmalı; en çok {MAX_CUSTOM_DAYS} gün seçilebilir.</p>}
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2.5">
        {([['Yayınlanan haber', num(d?.totalPosts), 'toplam'], ['Sayfa görüntülenme', num(d?.totalViews, paused), 'seçili dönem'], ['Tekil ziyaretçi', num(d?.uniqueVisitors, paused), 'seçili dönem'], ['Onay bekliyor', num(pending ?? undefined), 'şu an'], ['Kayıtlı kullanıcı', num(d?.totalUsers), 'toplam'], ['Sosyal erişim', '—', 'hesap raporlarında']] as const).map(([l, v, h]) => (
          <div key={l} className={cn(M_CARD, 'min-h-20 p-3')}><p className="text-[24px] font-semibold tabular-nums">{v}</p><p className="text-[14px] text-[rgb(var(--color-muted))]">{l}</p><p className="text-[12px] text-[rgb(var(--color-muted))]">{h}</p></div>
        ))}
      </div>
      {data === 'hata' ? <div role="alert" className="text-[15px]"><p>Analiz verisi okunamadı.</p><button type="button" onClick={() => setN(n + 1)} className={cn(M_SECONDARY, 'mt-3')}>Yeniden dene</button></div> : null}
      {paused ? <MInfo title="Ziyaret toplama kapalı" tone="warn">Maliyet nedeniyle sayfa ziyareti kaydedilmiyor; bu yüzden sayı yerine çizgi görünür. Haber başına okunma sayısı çalışıyor.</MInfo> : null}
      <MSection title="Raporlar">
        <p className="mb-2 text-[14px] text-[rgb(var(--color-muted))]">Üstteki web sayıları il, hesap ve kategoriye göre ayrılmadan kaydediliyor; bu kırılım yalnız sosyal raporda var.</p>
        <div className="space-y-2">
          <MRow href="/admin/most-read" icon={Newspaper} title="Web yayın performansı" desc="En çok okunan haberler" />
          <MRow href="/admin/sosyal/analiz" icon={BarChart3} title="Sosyal paylaşım sonuçları" desc="İl ve platform süzgeci, hesap satırları; 7, 14, 30 gün" />
          <MRow href="/admin/social/shares?sekme=gecmis" icon={Send} title="Gönderim geçmişi" desc="Platform, hesap ve biçim" />
          <MRow href="/admin/ai-usage" icon={Cpu} title="AI ve üretim kullanımı" desc="Kullanım ve maliyet kayıtları" />
        </div>
      </MSection>
      {d?.topPosts?.length ? (
        <MSection title="En çok okunan haberler">
          <ul className={cn(M_CARD, 'divide-y divide-[rgb(var(--color-border))] px-3')}>{d.topPosts.slice(0, 5).map((p) => <li key={p.id} className="flex items-center gap-3 py-2.5 text-[14px]"><span className="line-clamp-2 min-w-0 flex-1">{p.title}</span><span className="flex items-center gap-1 tabular-nums text-[rgb(var(--color-muted))]"><Activity className="h-3.5 w-3.5" aria-hidden />{num(p.views)}</span></li>)}</ul>
        </MSection>
      ) : null}
    </div>
  )
}
