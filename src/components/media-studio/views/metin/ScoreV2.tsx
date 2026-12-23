'use client'

/** SKOR VİDEOSU: maç seçimi · önizleme · ayarlar. Veri, seçim kuralları ve üretim ScoreStudio'dadır. */
import { useState } from 'react'
import { CalendarClock, Clapperboard, Download, Send, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DigestShare, type Digest } from '@/components/admin/social/ReelsStudio'
import { dateLabelTr, kickoffHm, SCORE_TEMPLATES, type ScoreMatch, type ScoreTemplateId, type ScoreTemplateInfo } from '@/lib/skor/scoreVideo'
import { DIGEST_COVERS } from '@/lib/reels/reelCoverModel'
import { STUDIO_WORK } from '../../shell/layout'
import { btn, Button, Drawer, EmptyState, ErrorState, Field, Segmented, Skeleton, Toggle } from '../../ui'
import { Workbench } from '../../ui/Workbench'
import { MusicSelect, useMusicTracks } from '../ai/MusicSelect'
import { clock, FrameStage, StagePanel } from './parts'

interface League { leagueId: string; leagueName: string; matches: ScoreMatch[] }
const score = (m: ScoreMatch) => (m.status === 'finished' && m.homeGoals != null ? `${m.homeGoals}-${m.awayGoals}` : m.status === 'live' ? 'Canlı' : kickoffHm(m))

export function ScoreV2(c: {
  tpl: ScoreTemplateId
  setTpl: (t: ScoreTemplateId) => void
  info: ScoreTemplateInfo
  date: string
  maxDate: string
  setDate: (d: string) => void
  range: 'day' | 'week'
  setRange: (r: 'day' | 'week') => void
  leagues: League[] | null
  loadError: string | null
  retry: () => void
  league: League | null
  setLeagueId: (id: string) => void
  eligible: ScoreMatch[]
  sel: string[]
  toggle: (id: string) => void
  chosen: ScoreMatch[]
  tooFew: boolean
  title: string
  setTitle: (v: string) => void
  round: string
  setRound: (v: string) => void
  music: string
  setMusic: (v: string) => void
  musics: ReadonlyArray<[string, string]>
  cover: string
  setCover: (v: string) => void
  voice: boolean
  setVoice: (v: boolean) => void
  busy: boolean
  elapsed: number
  build: () => void
  digest: Digest | null
}) {
  const [share, setShare] = useState(false)
  const tracks = useMusicTracks()
  const kind = c.info.needs === 'finished' ? 'bitmiş' : 'başlamamış'
  const heading = c.title.trim() || c.info.label

  const source = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 space-y-3 p-4 pb-3">
        <div className="flex gap-2">
          <input type="date" aria-label="Maç tarihi" value={c.date} max={c.maxDate} onChange={(e) => e.target.value && c.setDate(e.target.value)} className="st-input min-w-0 flex-1" />
          <Segmented label="Tarih aralığı" value={c.range} onChange={c.setRange} options={[{ id: 'day', label: 'O gün' }, { id: 'week', label: '7 gün' }]} />
        </div>
        {c.leagues?.length ? (
          <select aria-label="Lig" className="st-input" value={c.league?.leagueId ?? ''} onChange={(e) => c.setLeagueId(e.target.value)}>
            {c.leagues.map((l) => <option key={l.leagueId} value={l.leagueId}>{l.leagueName} ({l.matches.length} maç)</option>)}
          </select>
        ) : null}
      </div>
      {c.leagues === null ? (
        <div className="space-y-3 px-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : c.loadError ? (
        <ErrorState compact title="Maçlar yüklenemedi" text={c.loadError} onRetry={c.retry} />
      ) : !c.leagues.length ? (
        <EmptyState compact icon={CalendarClock} title="Bu tarihte futbol maçı yok" text="Başka bir gün seçin ya da aralığı 7 güne çıkarın." />
      ) : (
        <>
          <p className="st-meta shrink-0 px-4 pb-2">{c.chosen.length} / {c.info.max} maç seçili. Bu şablon {kind} maçları kullanır.</p>
          <ul aria-label="Maçlar" className="st-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            {c.league?.matches.map((m) => {
              const ok = c.eligible.some((x) => x.id === m.id)
              return (
                <li key={m.id}>
                  <label className={cn('flex min-h-12 items-center gap-3 rounded-lg px-2 py-1.5', ok ? 'cursor-pointer hover:bg-[rgb(var(--color-surface))]' : 'opacity-50')}>
                    <input type="checkbox" className="st-check" disabled={!ok} checked={ok && c.sel.includes(m.id)} onChange={() => c.toggle(m.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-semibold">{m.homeTeam} – {m.awayTeam}</span>
                      <span className="block text-[12px] text-[rgb(var(--color-muted))]">{c.range === 'week' ? `${dateLabelTr(m.dateYmd, false)} ` : ''}{kickoffHm(m)}</span>
                    </span>
                    <span className="shrink-0 rounded-md bg-[rgb(var(--color-surface))] px-2 py-0.5 text-[13px] font-bold tabular-nums">{score(m)}</span>
                  </label>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
  // Üretimden önce gerçek video yoktur: seçilen maçların sade bir dökümü gösterilir.
  const draft = (w: number) => {
    const k = w / 360
    return (
      <div className="absolute inset-0 flex flex-col bg-[rgb(var(--st-navy))] text-white" style={{ padding: 24 * k, gap: 10 * k }}>
        <p className="font-extrabold leading-tight" style={{ fontSize: 26 * k, marginTop: 24 * k }}>{heading}</p>
        <p className="text-white/75" style={{ fontSize: 14 * k }}>{[c.league?.leagueName, c.round.trim() || dateLabelTr(c.date)].filter(Boolean).join(' · ')}</p>
        <ul className="min-h-0 flex-1 overflow-hidden" style={{ marginTop: 8 * k }}>
          {c.chosen.slice(0, 9).map((m) => (
            <li key={m.id} className="flex items-center border-b border-white/15" style={{ padding: `${9 * k}px 0`, gap: 8 * k, fontSize: 14 * k }}>
              <span className="min-w-0 flex-1 truncate text-right font-semibold">{m.homeTeam}</span>
              <span className="shrink-0 bg-white text-center font-extrabold tabular-nums text-[rgb(var(--st-navy))]" style={{ width: 50 * k, borderRadius: 5 * k, padding: `${3 * k}px 0` }}>{score(m)}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{m.awayTeam}</span>
            </li>
          ))}
        </ul>
        <p className="text-center font-semibold text-white/75" style={{ fontSize: 13 * k }}>nahaber.com</p>
      </div>
    )
  }
  return (
    <div className={STUDIO_WORK} data-testid="score-studio">
      <Workbench
        id="skor"
        left={{ title: 'Maçlar', size: [360, 310, 480], content: source }}
        center={{
          title: 'Önizleme',
          content: (
            <StagePanel
              className="max-lg:h-[68dvh] max-lg:flex-none"
              head={<><h2 className="st-h3 flex-1">{c.digest ? 'Üretilen video' : 'Taslak'}</h2><span className={c.digest ? 'st-meta' : 'st-meta min-[1024px]:max-[1399px]:hidden'}>{c.digest ? clock(c.digest.seconds) : 'Son görünümü şablon belirler'}</span></>}
            >
              {c.digest ? (
                <FrameStage ratio={9 / 16}>{() => <video src={c.digest!.url} poster={c.digest!.coverUrl} controls playsInline className="h-full w-full bg-black object-contain" />}</FrameStage>
              ) : c.chosen.length ? (
                <FrameStage ratio={9 / 16}>{draft}</FrameStage>
              ) : (
                <EmptyState icon={Trophy} title="Maç seçilmedi" text="Seçtiğiniz maçlar burada listelenir." className="h-full" />
              )}
            </StagePanel>
          ),
        }}
        right={{
          title: 'Video ayarları',
          size: [340, 300, 440],
          content: (
            <div className="space-y-5 p-4">
              <div>
                <span className="st-label">Şablon</span>
                <div role="radiogroup" aria-label="Şablon" className="space-y-1">
                  {SCORE_TEMPLATES.map((t) => {
                    const on = t.id === c.tpl
                    return (
                      <button key={t.id} type="button" role="radio" aria-checked={on} data-testid={`score-tpl-${t.id}`} onClick={() => c.setTpl(t.id)} className={cn('block w-full rounded-lg border px-3 py-2 text-left', on ? 'border-[rgb(var(--color-brand))] bg-[rgb(var(--st-brand-soft))]' : 'border-transparent hover:bg-[rgb(var(--color-surface))]')}>
                        <span className="block text-[14px] font-semibold">{t.label}</span>
                        {on ? <span className="mt-0.5 block text-[13px] leading-[18px] text-[rgb(var(--text-secondary))]">{t.desc}</span> : null}
                      </button>
                    )
                  })}
                </div>
                {c.info.standings === true ? <p className="st-meta mt-2">Puan durumu kendiliğinden eklenir.</p> : null}
              </div>
              <Field label="Başlık"><input value={c.title} maxLength={40} placeholder={c.info.label} onChange={(e) => c.setTitle(e.target.value)} className="st-input" /></Field>
              {c.info.when === 'hafta' ? <Field label="Hafta etiketi" hint="İsteğe bağlı."><input value={c.round} maxLength={24} placeholder="15. hafta" onChange={(e) => c.setRound(e.target.value)} className="st-input" /></Field> : null}
              <div><span className="st-label">Müzik</span><MusicSelect label="Müzik" tracks={tracks} builtin={[...c.musics]} value={c.music} onChange={c.setMusic} /></div>
              <Field label="Instagram kapağı" hint="Başlık ve lig adıyla çizilir."><select value={c.cover} onChange={(e) => c.setCover(e.target.value)} className="st-input">{DIGEST_COVERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
              <Toggle label="Skorlar sesli okunsun" checked={c.voice} onChange={c.setVoice} />
            </div>
          ),
        }}
        footer={
          <>
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="truncate text-[14px] font-semibold">{c.busy ? `Üretiliyor, ${c.elapsed} sn` : c.league ? c.league.leagueName : c.leagues === null ? 'Maçlar yükleniyor' : 'Lig seçilmedi'}</p>
              <p className={cn('truncate text-[13px]', c.tooFew && c.league ? 'font-semibold text-[rgb(var(--st-warn))]' : 'text-[rgb(var(--color-muted))]')}>{c.tooFew && c.league ? `En az ${c.info.min} ${kind} maç seçin` : `${c.info.label} · ${c.chosen.length} maç`}</p>
            </div>
            {c.digest ? (
              <>
                {c.digest.coverUrl ? <a href={c.digest.coverUrl} target="_blank" rel="noreferrer" className={btn('ghost')}>Kapağı aç</a> : null}
                <a href={c.digest.url} target="_blank" rel="noreferrer" className={btn()}><Download aria-hidden="true" /> İndir</a>
                <Button icon={Clapperboard} busy={c.busy} disabled={!c.league || c.tooFew} onClick={c.build} data-testid="score-build">Yeniden üret</Button>
                <Button variant="primary" icon={Send} onClick={() => setShare(true)}>Paylaş</Button>
              </>
            ) : (
              <Button variant="primary" icon={Clapperboard} busy={c.busy} disabled={!c.league || c.tooFew} onClick={c.build} data-testid="score-build" className="max-sm:w-full">Videoyu üret</Button>
            )}
          </>
        }
      />
      <Drawer open={share && Boolean(c.digest)} onClose={() => setShare(false)} title="Videoyu paylaş" width={520}>{c.digest ? <DigestShare digest={c.digest} /> : null}</Drawer>
    </div>
  )
}
