import 'server-only'

/**
 * SKOR VİDEOLARI (10 Ara 2026) — Medya Stüdyosu «Skor» bölümü.
 * Maçlar ve puan durumu NaHaber Skor modülünden (sportsMatches / sportsStandings) okunur;
 * video renderScore ile üretilir ve toplu videolarla aynı kayda (reelDigests, kind 'skor')
 * yazılır — böylece mevcut «Toplu video paylaş» akışı (onaylı, hesap seçerek) aynen çalışır.
 */
import { createHash } from 'node:crypto'
import { getAdminFirestore, getAdminStorage } from '@/lib/firebase/admin'
import { getStandingsDoc, queryMatchesBySportDate } from '@/lib/skor/store'
import type { SportsMatchDoc, SportsStandingRow } from '@/lib/skor/types'
import {
  dateLabelTr, matchesForTemplate, rankMoves, scoreCaption, scoreNarration, scoreTemplate, standingsSnapshot, validateScoreSelection,
  type ScoreMatch, type ScoreTemplateId, type ScoreVideoData,
} from '@/lib/skor/scoreVideo'
import { writeWav } from './audio'
import { DIGEST_COLLECTION, type DigestRecord } from './digestService'
import { digestCoverVariant, digestLibraryMusic, saveDigestCover } from './digestExtras'
import { parsePersonas, personaFor } from './personas'
import { isReelMusic, type ReelMusic } from './reelOptions'
import { reelsEnabled } from './reelService'
import type { VideoSignature } from './reelTheme'
import { renderScore } from './renderScore'
import { readSameVoice } from './voice'
import { getReelVoiceSettings } from './voiceSettings'
import { accountMarkMeta } from '@/lib/social/accountMarkRules'

const BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET ?? `${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}.firebasestorage.app`
const SNAP_COLLECTION = 'scoreVideoSnapshots'

export type ScoreLeagueGroup = { leagueId: string; leagueName: string; country: string; season: string; matches: ScoreMatch[] }

const ymdShift = (ymd: string, d: number) => new Date(Date.parse(`${ymd}T12:00:00Z`) + d * 86400_000).toISOString().slice(0, 10)
export const isYmd = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

/** «hafta» = seçilen günle biten 7 gün. */
export function rangeDays(dateYmd: string, range: 'day' | 'week'): string[] {
  return range === 'day' ? [dateYmd] : Array.from({ length: 7 }, (_, i) => ymdShift(dateYmd, i - 6))
}

const toMatch = (m: SportsMatchDoc): ScoreMatch => ({
  id: m.id, leagueId: m.leagueId, leagueName: m.leagueName, kickoff: m.kickoff, dateYmd: m.dateYmd, status: m.status,
  homeTeam: m.homeTeam, homeLogo: m.homeLogo, awayTeam: m.awayTeam, awayLogo: m.awayLogo, homeGoals: m.homeGoals, awayGoals: m.awayGoals,
})

/** Gün / hafta içindeki futbol maçları, lige göre gruplu (maç sayısı çok olan lig önce). */
export async function listScoreMatches(dateYmd: string, range: 'day' | 'week'): Promise<ScoreLeagueGroup[]> {
  const days = rangeDays(dateYmd, range)
  const docs = (await Promise.all(days.map((d) => queryMatchesBySportDate('futbol', d).catch(() => [])))).flat()
  const groups = new Map<string, ScoreLeagueGroup>()
  for (const m of docs) {
    if (m.status === 'cancelled' || m.status === 'postponed') continue
    const g = groups.get(m.leagueId) ?? { leagueId: m.leagueId, leagueName: m.leagueName, country: m.country, season: String(m.season), matches: [] }
    g.matches.push(toMatch(m))
    groups.set(m.leagueId, g)
  }
  return [...groups.values()]
    .map((g) => ({ ...g, matches: g.matches.sort((a, b) => a.kickoff.localeCompare(b.kickoff)) }))
    .sort((a, b) => b.matches.length - a.matches.length || a.leagueName.localeCompare(b.leagueName, 'tr'))
}

/** Önceki puan durumu fotoğrafına göre ▲▼; bugünkü fotoğraf kaydedilir (önceki gün olan «önceki» olur). */
async function movesFor(leagueId: string, season: string, rows: SportsStandingRow[], today: string): Promise<Record<string, number>> {
  const ref = getAdminFirestore().collection(SNAP_COLLECTION).doc(`${leagueId}_${season}`.replace(/\//g, '_'))
  const snap = await ref.get().catch(() => null)
  const cur = snap?.exists ? (snap.data() as { ymd?: string; ranks?: Record<string, number>; prev?: Record<string, number> | null }) : null
  const prev = cur?.ymd === today ? (cur.prev ?? null) : (cur?.ranks ?? null)
  await ref.set({ ymd: today, ranks: standingsSnapshot(rows), prev }).catch(() => {})
  return rankMoves(rows, prev)
}

async function fetchLogo(url: string): Promise<Buffer | null> {
  if (!/^https:\/\//.test(url)) return null
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(4000) })
    if (!r.ok) return null
    const b = Buffer.from(await r.arrayBuffer())
    return b.length > 64 && b.length < 2_000_000 ? b : null
  } catch {
    return null
  }
}

const silence = (s: number) => writeWav({ sampleRate: 24000, data: new Float32Array(Math.round(s * 24000)) })

export type ScoreVideoOptions = {
  template: ScoreTemplateId
  leagueId: string
  dateYmd: string
  range: 'day' | 'week'
  matchIds: string[]
  title?: string | null
  roundLabel?: string | null
  /** Hazır müziğin adı ya da Müzik deposundaki parçanın kimliği (mu…) */
  music?: string | null
  /** Kapak görünümü (manset, panel, bulten, foto) ya da «yok» */
  cover?: string | null
  /** false = seslendirme yok (yalnız müzik) */
  voice: boolean
  personaId?: string | null
  signature?: VideoSignature | null
  actorUid: string
}

export async function buildScoreVideo(o: ScoreVideoOptions): Promise<DigestRecord> {
  if (!reelsEnabled()) throw new Error('reels: SOCIAL_REELS_ENABLED=false')
  const tpl = scoreTemplate(o.template)
  const groups = await listScoreMatches(o.dateYmd, o.range)
  const g = groups.find((x) => x.leagueId === o.leagueId)
  if (!g) throw new Error('skor: bu tarihte bu ligde maç yok')
  const picked = new Set(o.matchIds)
  const chosen = matchesForTemplate(o.template, g.matches.filter((m) => picked.has(m.id)))
  const st = tpl.standings ? await getStandingsDoc(g.leagueId, g.season).catch(() => null) : null
  const rows = st?.rows ?? []
  const err = validateScoreSelection(o.template, chosen, rows)
  if (err) throw new Error(`skor: ${err}`)
  // seslendirmeden önce denetlenir: silinmiş müzik için ses kotası harcanmaz
  const lib = await digestLibraryMusic(o.music, 'spor', g.leagueId)
  const data: ScoreVideoData = {
    template: o.template,
    title: (o.title?.trim() || tpl.label).slice(0, 40),
    dateLabel: o.range === 'week' ? `${dateLabelTr(ymdShift(o.dateYmd, -6), false)} – ${dateLabelTr(o.dateYmd, false)}` : dateLabelTr(o.dateYmd),
    leagueName: g.leagueName,
    roundLabel: (o.roundLabel ?? '').replace(/\s+/g, ' ').trim().slice(0, 24),
    matches: chosen,
    standings: rows,
    moves: rows.length ? await movesFor(g.leagueId, g.season, rows, o.dateYmd) : {},
  }
  const nar = scoreNarration(data)

  let intro = silence(0.6)
  let scenes = nar.scenes.map(() => silence(1.2))
  let outro = silence(1.0)
  if (o.voice) {
    const settings = await getReelVoiceSettings()
    const anchor = personaFor(parsePersonas(settings.personas), 'spor', o.personaId)
    const all = await readSameVoice([nar.intro, ...nar.scenes, nar.outro].map((text) => ({ text, timeoutMs: 30_000, choice: { voice: anchor.voice, rate: 1.0, mood: 'lively' as const } })))
    const wavs = all.map((x) => x.wav)
    intro = wavs[0]!
    scenes = wavs.slice(1, -1)
    outro = wavs[wavs.length - 1]!
  }

  const logoUrls = new Map<string, string>()
  for (const m of chosen) {
    if (m.homeLogo) logoUrls.set(m.homeTeam, m.homeLogo)
    if (m.awayLogo) logoUrls.set(m.awayTeam, m.awayLogo)
  }
  for (const r of rows.slice(0, 20)) if (r.teamLogo) logoUrls.set(r.teamName, r.teamLogo)
  const logos: Record<string, Buffer> = {}
  await Promise.all([...logoUrls].slice(0, 30).map(async ([team, url]) => {
    const b = await fetchLogo(url)
    if (b) logos[team] = b
  }))

  const r = await renderScore({
    data, introVoiceWav: intro, sceneVoiceWavs: scenes, outroVoiceWav: outro, logos,
    music: isReelMusic(o.music) ? (o.music as ReelMusic) : 'auto',
    ...(lib ? { musicFile: lib.file, musicVolume: lib.volume } : {}),
    signature: o.signature ?? { mode: 'nahaber' },
  })
  const id = createHash('sha1').update(`skor|${o.template}|${chosen.map((m) => m.id).join(',')}|${Date.now()}`).digest('hex').slice(0, 20)
  const file = getAdminStorage().bucket(BUCKET).file(`videos/reels/digest_${id}.mp4`)
  await file.save(r.mp4, { resumable: false, metadata: { contentType: 'video/mp4', cacheControl: 'public, max-age=86400', ...((o.signature?.mode ?? 'nahaber') === 'nahaber' ? { metadata: accountMarkMeta('dikey', r.seconds) } : {}) } })
  await file.makePublic()
  const coverUrl = await saveDigestCover(id, { headline: data.title, category: g.leagueName, place: data.roundLabel || data.dateLabel, variant: digestCoverVariant(o.cover), style: 'spor', signature: o.signature })
  const rec: DigestRecord = {
    id,
    newsIds: [],
    title: data.title,
    url: `https://storage.googleapis.com/${BUCKET}/videos/reels/digest_${id}.mp4`,
    caption: scoreCaption(data),
    seconds: r.seconds,
    createdAt: Date.now(),
    by: o.actorUid,
    lines: o.voice ? [nar.intro, ...nar.scenes, nar.outro] : [],
    kind: 'skor',
    ...(coverUrl ? { coverUrl } : {}),
  }
  await getAdminFirestore().collection(DIGEST_COLLECTION).doc(id).set(rec)
  return rec
}
