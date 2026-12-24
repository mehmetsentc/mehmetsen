'use client'

/**
 * SKOR VİDEOLARI (10 Ara 2026) — Medya Merkezi «Skor videosu»: günün / haftanın futbol maçlarını seç,
 * altı şablondan birini seç, video üret. Paylaşım mevcut toplu video paylaşımıyla (hesap seçerek, onaylı).
 */
import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BarChart3, CalendarClock, Layers, ListOrdered, Loader2, Table2, Trophy } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStudioShell } from '@/components/media-studio/shell/StudioShellContext'
import { STUDIO_CONTENT } from '@/components/media-studio/shell/layout'
import { ScoreV2 } from '@/components/media-studio/views/metin/ScoreV2'
import { cn } from '@/lib/utils'
import { reelsCall } from '@/components/admin/social/reelsApi'
import { DigestShare, type Digest } from '@/components/admin/social/ReelsStudio'
import { SCORE_TEMPLATES, kickoffHm, matchesForTemplate, scoreTemplate, type ScoreMatch, type ScoreTemplateId } from '@/lib/skor/scoreVideo'

type League = { leagueId: string; leagueName: string; country: string; season: string; matches: ScoreMatch[] }

const ICON: Record<ScoreTemplateId, typeof Trophy> = {
  gunun_sonuclari: ListOrdered,
  skor_kartlari: Layers,
  hafta_puan: Table2,
  zirve_yarisi: Trophy,
  hafta_istatistik: BarChart3,
  mac_programi: CalendarClock,
}
const SWATCH: Record<ScoreTemplateId, string> = {
  gunun_sonuclari: '#0E1726',
  skor_kartlari: '#141414',
  hafta_puan: '#0B2A1C',
  zirve_yarisi: '#1A1033',
  hafta_istatistik: '#0F1A12',
  mac_programi: '#F4F1EA',
}
const MUSIC: Array<[string, string]> = [['auto', 'Otomatik (enerjik)'], ['enerjik', 'Enerjik'], ['modern', 'Modern'], ['kurumsal', 'Kurumsal'], ['sondakika', 'Son dakika'], ['none', 'Müzik yok']]

const todayTr = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10)

export function ScoreStudio({ onBack }: { onBack: () => void }) {
  const { active: shell } = useStudioShell()
  const [tpl, setTpl] = useState<ScoreTemplateId>('gunun_sonuclari')
  const info = scoreTemplate(tpl)
  const [date, setDate] = useState(todayTr())
  const [range, setRange] = useState<'day' | 'week'>('day')
  const [leagues, setLeagues] = useState<League[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [tryNo, setTryNo] = useState(0)
  const [leagueId, setLeagueId] = useState<string | null>(null)
  const [sel, setSel] = useState<string[]>([])
  const [title, setTitle] = useState('')
  const [round, setRound] = useState('')
  const [music, setMusic] = useState('auto')
  const [cover, setCover] = useState('manset')
  const [voice, setVoice] = useState(true)
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [digest, setDigest] = useState<Digest | null>(null)

  // hafta şablonları haftayı, diğerleri günü açar (kullanıcı değiştirebilir)
  useEffect(() => setRange(info.when === 'hafta' ? 'week' : 'day'), [info.when])

  useEffect(() => {
    let live = true
    setLeagues(null)
    setLoadError(null)
    void reelsCall<{ leagues: League[] }>('GET', `/api/admin/social/reels/skor?date=${date}&range=${range}`).then((r) => {
      if (!live) return
      if (!r.ok) return void (toast.error(r.error), setLoadError(r.error), setLeagues([]))
      setLeagues(r.data.leagues)
      setLeagueId((cur) => (cur && r.data.leagues.some((l) => l.leagueId === cur) ? cur : r.data.leagues[0]?.leagueId ?? null))
    })
    return () => void (live = false)
  }, [date, range, tryNo])

  const league = leagues?.find((l) => l.leagueId === leagueId) ?? null
  const eligible = useMemo(() => (league ? league.matches.filter((m) => (info.needs === 'finished' ? m.status === 'finished' && m.homeGoals != null : m.status === 'upcoming')) : []), [league, info.needs])
  // şablon ya da lig değişince uygun maçların hepsi (en çok şablon sınırı kadar) seçili gelir
  useEffect(() => setSel(eligible.slice(0, info.max).map((m) => m.id)), [eligible, info.max])

  const chosen = league ? matchesForTemplate(tpl, league.matches.filter((m) => sel.includes(m.id))) : []
  const tooFew = chosen.length < info.min
  const toggle = (id: string) => setSel((c) => (c.includes(id) ? c.filter((x) => x !== id) : c.length >= info.max ? c : [...c, id]))

  const build = async () => {
    if (!league) return
    setBusy(true)
    setDigest(null)
    setElapsed(0)
    const t0 = Date.now()
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000)
    const r = await reelsCall<{ digest: Digest }>('POST', '/api/admin/social/reels/skor', {
      template: tpl, leagueId: league.leagueId, date, range, matchIds: chosen.map((m) => m.id),
      title: title.trim() || undefined, roundLabel: round.trim() || undefined, music, cover, voice,
    })
    clearInterval(tick)
    setBusy(false)
    if (!r.ok) return void toast.error(r.error)
    setDigest(r.data.digest)
    toast.success('Skor videosu hazır')
  }

  if (shell)
    return (
      <ScoreV2
        {...{ tpl, setTpl, info, date, setDate, range, setRange, leagues, loadError, league, setLeagueId, eligible, sel, toggle, chosen, tooFew, title, setTitle, round, setRound, music, setMusic, cover, setCover, voice, setVoice, busy, elapsed, digest }}
        maxDate={todayTr()}
        musics={MUSIC}
        retry={() => setTryNo((n) => n + 1)}
        build={() => void build()}
      />
    )

  const card = 'rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]'
  return (
    <div className={cn('space-y-4', shell ? STUDIO_CONTENT : 'p-3 lg:p-4')} data-testid="score-studio">
      {/* V2 kabuğunda başlık ve geri düğmesi üst çubuktadır */}
      {shell ? null : (
        <div className="flex items-center gap-3">
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 rounded-lg border border-[rgb(var(--color-border))] px-2.5 py-1.5 text-sm font-semibold">
            <ArrowLeft className="h-4 w-4" /> Geri
          </button>
          <div>
            <h1 className="text-lg font-extrabold text-[rgb(var(--color-text))]">Skor videosu</h1>
            <p className="text-xs text-[rgb(var(--color-muted))]">Maçları seç, şablonu seç; skorlar ve puan durumu Skor sayfasındaki veriden gelir.</p>
          </div>
        </div>
      )}

      <section className={cn(card, 'p-3')}>
        <h2 className="mb-2 text-sm font-bold">1 · Şablon</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          {SCORE_TEMPLATES.map((t) => {
            const Icon = ICON[t.id]
            const light = t.id === 'mac_programi'
            return (
              <button key={t.id} type="button" onClick={() => setTpl(t.id)} data-testid={`score-tpl-${t.id}`}
                className={cn('flex flex-col gap-1 rounded-xl border-2 p-2.5 text-left', tpl === t.id ? 'border-red-600' : 'border-transparent')}
                style={{ background: SWATCH[t.id], color: light ? '#141414' : '#fff' }}>
                <span className="flex items-center justify-between">
                  <Icon className="h-5 w-5" style={{ color: light ? '#E30A17' : '#FFD21F' }} />
                  <span className="rounded-full px-1.5 text-[10px] font-bold" style={{ background: light ? '#14141418' : '#ffffff22' }}>{t.when}</span>
                </span>
                <span className="text-[13px] font-extrabold leading-tight">{t.label}</span>
                <span className="text-[11px] leading-snug opacity-75">{t.desc}</span>
              </button>
            )
          })}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <section className={cn(card, 'space-y-3 p-3')}>
          <h2 className="text-sm font-bold">2 · Maçlar</h2>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input type="date" value={date} max={todayTr()} onChange={(e) => e.target.value && setDate(e.target.value)} className="rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1" />
            {(['day', 'week'] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRange(r)} className={cn('rounded-full border px-3 py-1 text-xs font-bold', range === r ? 'border-red-600 bg-red-600 text-white' : 'border-[rgb(var(--color-border))]')}>
                {r === 'day' ? 'O gün' : 'Son 7 gün'}
              </button>
            ))}
          </div>
          {leagues === null ? (
            <p className="flex items-center gap-2 text-xs text-[rgb(var(--color-muted))]"><Loader2 className="h-4 w-4 animate-spin" /> Maçlar yükleniyor…</p>
          ) : leagues.length === 0 ? (
            <p className="text-xs text-[rgb(var(--color-muted))]">Bu tarihte futbol maçı bulunamadı.</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {leagues.map((l) => (
                  <button key={l.leagueId} type="button" onClick={() => setLeagueId(l.leagueId)} className={cn('rounded-full border px-2.5 py-1 text-xs font-semibold', l.leagueId === leagueId ? 'border-[rgb(var(--color-text))] bg-[rgb(var(--color-text))] text-[rgb(var(--color-bg))]' : 'border-[rgb(var(--color-border))]')}>
                    {l.leagueName} <span className="opacity-60">({l.matches.length})</span>
                  </button>
                ))}
              </div>
              <p className="text-xs text-[rgb(var(--color-muted))]">
                Bu şablon {info.needs === 'finished' ? 'bitmiş' : 'başlamamış'} maçları kullanır · seçili {chosen.length}/{info.max}
                {info.standings === true ? ' · puan durumu otomatik eklenir' : ''}
              </p>
              <ul className="max-h-[420px] divide-y divide-[rgb(var(--color-border))] overflow-auto rounded-xl border border-[rgb(var(--color-border))]">
                {(league?.matches ?? []).map((m) => {
                  const ok = eligible.some((x) => x.id === m.id)
                  return (
                    <li key={m.id}>
                      <label className={cn('flex items-center gap-2 px-3 py-2 text-sm', ok ? 'cursor-pointer' : 'opacity-40')}>
                        <input type="checkbox" disabled={!ok} checked={ok && sel.includes(m.id)} onChange={() => toggle(m.id)} />
                        <span className="w-12 shrink-0 text-xs text-[rgb(var(--color-muted))]">{range === 'week' ? m.dateYmd.slice(5).split('-').reverse().join('.') : kickoffHm(m)}</span>
                        <span className="flex-1 truncate text-right font-semibold">{m.homeTeam}</span>
                        <span className={cn('w-14 shrink-0 rounded px-1 text-center text-xs font-extrabold', m.status === 'finished' ? 'bg-yellow-300 text-black' : 'bg-[rgb(var(--color-border))]')}>
                          {m.status === 'finished' ? `${m.homeGoals}-${m.awayGoals}` : m.status === 'live' ? 'canlı' : kickoffHm(m)}
                        </span>
                        <span className="flex-1 truncate font-semibold">{m.awayTeam}</span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </section>

        <section className={cn(card, 'space-y-3 p-3 text-sm')}>
          <h2 className="font-bold">3 · Ayarlar ve üretim</h2>
          <label className="block text-xs font-semibold">Başlık
            <input value={title} maxLength={40} placeholder={info.label} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 font-normal" />
          </label>
          {info.when === 'hafta' ? (
            <label className="block text-xs font-semibold">Hafta etiketi (isteğe bağlı)
              <input value={round} maxLength={24} placeholder="15. hafta" onChange={(e) => setRound(e.target.value)} className="mt-1 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 font-normal" />
            </label>
          ) : null}
          <label className="block text-xs font-semibold">Müzik
            <select value={music} onChange={(e) => setMusic(e.target.value)} className="mt-1 w-full rounded-lg border border-[rgb(var(--color-border))] bg-transparent px-2 py-1.5 font-normal">
              {MUSIC.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs font-semibold">
            <input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} /> Seslendirme (skorlar sesli okunur)
          </label>
          <button type="button" disabled={busy || !league || tooFew} onClick={() => void build()} data-testid="score-build"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 font-extrabold text-white disabled:opacity-50">
            {busy ? <><Loader2 className="h-4 w-4 animate-spin" /> Üretiliyor… {elapsed} sn</> : 'Videoyu üret'}
          </button>
          {tooFew && league ? <p className="text-xs text-red-600">Bu şablon için en az {info.min} {info.needs === 'finished' ? 'bitmiş' : 'başlamamış'} maç seçin.</p> : null}
          {digest ? (
            <div className="space-y-2 border-t border-[rgb(var(--color-border))] pt-3">
              <video src={digest.url} controls playsInline className="mx-auto rounded-xl bg-black" style={{ maxHeight: 480, maxWidth: '100%' }} />
              <p className="text-center text-xs text-[rgb(var(--color-muted))]">{digest.title} · {Math.round(digest.seconds)} sn</p>
              <DigestShare digest={digest} />
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}
