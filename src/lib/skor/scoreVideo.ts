/**
 * SKOR VİDEOLARI (10 Ara 2026) — Medya Stüdyosu «Skor» bölümündeki altı toplu skor şablonu için
 * saf hesaplar (sunucu, istemci ve testler ortak). Veri NaHaber Skor modülünden gelir
 * (sportsMatches / sportsStandings); seslendirme metni yalnız bu sayılardan kurulur (uydurma yok).
 */
import type { SportsMatchDoc, SportsStandingRow } from './types'

export type ScoreTemplateId =
  | 'gunun_sonuclari'
  | 'hafta_puan'
  | 'skor_kartlari'
  | 'mac_programi'
  | 'zirve_yarisi'
  | 'hafta_istatistik'

export type ScoreTemplateInfo = {
  id: ScoreTemplateId
  label: string
  desc: string
  /** hangi maçlar: biten / başlamamış */
  needs: 'finished' | 'upcoming'
  /** puan durumu gerekir mi (zorunlu = true, isteğe bağlı = 'optional') */
  standings: boolean | 'optional'
  min: number
  max: number
  when: 'gün' | 'hafta' | 'maç öncesi'
}

export const SCORE_TEMPLATES: ScoreTemplateInfo[] = [
  { id: 'gunun_sonuclari', label: 'Günün sonuçları', desc: 'Günün maçları tek listede, en farklı skor vurgulu', needs: 'finished', standings: false, min: 2, max: 8, when: 'gün' },
  { id: 'skor_kartlari', label: 'Skor kartları', desc: 'Her maç tam ekran kart, sonda gecenin özeti', needs: 'finished', standings: false, min: 2, max: 8, when: 'gün' },
  { id: 'hafta_puan', label: 'Hafta sonuçları + puan durumu', desc: 'Haftanın skorları, ardından puan tablosu', needs: 'finished', standings: true, min: 1, max: 10, when: 'hafta' },
  { id: 'zirve_yarisi', label: 'Zirve yarışı', desc: 'İlk 5 takımın puanı çubuk grafikte, lider farkı', needs: 'finished', standings: true, min: 0, max: 10, when: 'hafta' },
  { id: 'hafta_istatistik', label: 'Haftanın istatistikleri', desc: 'Toplam gol, ev/deplasman, en gollü maç', needs: 'finished', standings: 'optional', min: 3, max: 12, when: 'hafta' },
  { id: 'mac_programi', label: 'Maç programı', desc: 'Başlamamış maçlar saat saat, derbi vurgulu', needs: 'upcoming', standings: 'optional', min: 1, max: 8, when: 'maç öncesi' },
]

export const isScoreTemplate = (v: unknown): v is ScoreTemplateId => SCORE_TEMPLATES.some((t) => t.id === v)
export const scoreTemplate = (id: ScoreTemplateId): ScoreTemplateInfo => SCORE_TEMPLATES.find((t) => t.id === id)!

export type ScoreMatch = Pick<
  SportsMatchDoc,
  'id' | 'leagueId' | 'leagueName' | 'kickoff' | 'dateYmd' | 'status' | 'homeTeam' | 'homeLogo' | 'awayTeam' | 'awayLogo' | 'homeGoals' | 'awayGoals'
>

export const isFinished = (m: ScoreMatch) => m.status === 'finished' && m.homeGoals != null && m.awayGoals != null

const TR_UP = (s: string) => s.toLocaleUpperCase('tr-TR')
const SKIP_WORDS = new Set(['FK', 'SK', 'FC', 'AŞ', 'A.Ş.', 'JK', 'KULÜBÜ', 'SPOR', 'BELEDİYESPOR', 'BLD.', 'BB'])

/** Logo yoksa rozet için 2–3 harf: «Kartalspor» → KAR, «Ova Gücü» → OG, «Galatasaray A.Ş.» → GAL. */
export function teamCode(name: string): string {
  const words = TR_UP(name.replace(/[^\p{L}\p{N}\s.]/gu, ' ')).split(/\s+/).filter(Boolean)
  const core = words.filter((w) => !SKIP_WORDS.has(w))
  const ws = core.length ? core : words
  if (ws.length >= 2) return ws.slice(0, 3).map((w) => w[0]).join('').slice(0, 3)
  return (ws[0] ?? '?').replace(/\./g, '').slice(0, 3)
}

/** Takım adından kararlı renk (logo yokken rozet ve kart zemini). */
const TEAM_COLORS = ['#C8102E', '#1F4E9C', '#0B7A3B', '#E86A10', '#5B2C83', '#0F6E8C', '#7A1F2B', '#B8860B', '#2F4F4F', '#8B1E5B', '#1D6F42', '#C2410C']
export function teamColor(name: string): string {
  let h = 0
  for (const ch of TR_UP(name)) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return TEAM_COLORS[h % TEAM_COLORS.length]!
}

export function shortTeam(name: string, max = 16): string {
  const n = name.replace(/\s+(A\.Ş\.|AŞ|Kulübü)$/i, '').trim()
  return n.length <= max ? n : `${n.slice(0, max - 1).trimEnd()}.`
}

/** İstanbul saati «20:45». */
export function kickoffHm(m: Pick<ScoreMatch, 'kickoff'>): string {
  const t = Date.parse(m.kickoff)
  if (!Number.isFinite(t)) return '--:--'
  const d = new Date(t + 3 * 3600_000)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

export function dateLabelTr(ymd: string, withWeekday = true): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  if (!Number.isFinite(d.getTime())) return ymd
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', ...(withWeekday ? { weekday: 'long' } : {}), timeZone: 'UTC' })
}

export const goalDiff = (m: ScoreMatch) => Math.abs((m.homeGoals ?? 0) - (m.awayGoals ?? 0))
export const totalGoals = (m: ScoreMatch) => (m.homeGoals ?? 0) + (m.awayGoals ?? 0)

/** En farklı biten maç (eşitlikte daha çok gollü). Farkı 2'den azsa vurgulanmaz. */
export function biggestWin(ms: ScoreMatch[]): ScoreMatch | null {
  const f = ms.filter(isFinished).sort((a, b) => goalDiff(b) - goalDiff(a) || totalGoals(b) - totalGoals(a))
  return f[0] && goalDiff(f[0]) >= 2 ? f[0] : null
}

export function mostGoals(ms: ScoreMatch[]): ScoreMatch | null {
  const f = ms.filter(isFinished).sort((a, b) => totalGoals(b) - totalGoals(a) || goalDiff(b) - goalDiff(a))
  return f[0] && totalGoals(f[0]) > 0 ? f[0] : null
}

export type WeekStats = {
  matches: number
  goals: number
  avg: number
  home: number
  away: number
  draw: number
  goalless: number
  mostGoals: ScoreMatch | null
  surprise: { match: ScoreMatch; why: string } | null
}

/** Hafta istatistikleri; sürpriz = puan tablosunda en az 6 sıra alttaki takımın galibiyeti, yoksa deplasman galibiyeti. */
export function weekStats(ms: ScoreMatch[], rows: SportsStandingRow[] = []): WeekStats {
  const f = ms.filter(isFinished)
  const goals = f.reduce((s, m) => s + totalGoals(m), 0)
  const home = f.filter((m) => m.homeGoals! > m.awayGoals!).length
  const away = f.filter((m) => m.homeGoals! < m.awayGoals!).length
  const draw = f.length - home - away
  const rank = rankLookup(rows)
  let surprise: WeekStats['surprise'] = null
  let best = 0
  for (const m of f) {
    if (m.homeGoals === m.awayGoals) continue
    const winner = m.homeGoals! > m.awayGoals! ? m.homeTeam : m.awayTeam
    const loser = winner === m.homeTeam ? m.awayTeam : m.homeTeam
    const rw = rank(winner)
    const rl = rank(loser)
    if (rw && rl && rw - rl >= 6 && rw - rl > best) {
      best = rw - rl
      surprise = { match: m, why: `${shortTeam(winner)} (${rw}.), ${shortTeam(loser)} (${rl}.) karşısında kazandı` }
    }
  }
  if (!surprise) {
    const aw = f.filter((m) => m.homeGoals! < m.awayGoals!).sort((a, b) => goalDiff(b) - goalDiff(a))[0]
    if (aw) surprise = { match: aw, why: `${shortTeam(aw.awayTeam)} deplasmanda kazandı` }
  }
  return {
    matches: f.length,
    goals,
    avg: f.length ? Math.round((goals / f.length) * 10) / 10 : 0,
    home,
    away,
    draw,
    goalless: f.filter((m) => totalGoals(m) === 0).length,
    mostGoals: mostGoals(f),
    surprise,
  }
}

const norm = (s: string) => TR_UP(s).replace(/[^\p{L}\p{N}]/gu, '')

/** Takım adı → sıra (puan tablosundaki adla birebir olmayabilir: harf/boşluk farkı yok sayılır). */
export function rankLookup(rows: SportsStandingRow[]): (team: string) => number | null {
  const map = new Map(rows.map((r) => [norm(r.teamName), r.rank]))
  return (team) => map.get(norm(team)) ?? null
}

/** Derbi / zirve maçı: iki takım da ilk 5'te ya da aralarında ≤ 3 puan ve ikisi de ilk 8'de. */
export function bigMatchNote(m: ScoreMatch, rows: SportsStandingRow[]): string | null {
  if (!rows.length) return null
  const byName = new Map(rows.map((r) => [norm(r.teamName), r]))
  const a = byName.get(norm(m.homeTeam))
  const b = byName.get(norm(m.awayTeam))
  if (!a || !b) return null
  const gap = Math.abs(a.points - b.points)
  if (a.rank <= 5 && b.rank <= 5) return `${Math.min(a.rank, b.rank)}. ile ${Math.max(a.rank, b.rank)}. karşı karşıya, fark ${gap} puan`
  if (a.rank <= 8 && b.rank <= 8 && gap <= 3) return `İki takım arasında ${gap} puan fark var`
  return null
}

/** Başlama saatine göre gruplar (sıralı). */
export function groupByKickoff(ms: ScoreMatch[]): Array<{ hm: string; matches: ScoreMatch[] }> {
  const sorted = [...ms].sort((a, b) => a.kickoff.localeCompare(b.kickoff))
  const out: Array<{ hm: string; matches: ScoreMatch[] }> = []
  for (const m of sorted) {
    const hm = kickoffHm(m)
    const last = out[out.length - 1]
    if (last && last.hm === hm) last.matches.push(m)
    else out.push({ hm, matches: [m] })
  }
  return out
}

/** Puan tablosunda önceki sıraya göre değişim (+ yukarı, − aşağı); önceki yoksa 0. */
export function rankMoves(rows: SportsStandingRow[], prev: Record<string, number> | null): Record<string, number> {
  const out: Record<string, number> = {}
  for (const r of rows) {
    const p = prev?.[norm(r.teamName)]
    out[r.teamName] = p ? p - r.rank : 0
  }
  return out
}

export function standingsSnapshot(rows: SportsStandingRow[]): Record<string, number> {
  return Object.fromEntries(rows.map((r) => [norm(r.teamName), r.rank]))
}

/** Puan tablosunda gösterilecek satırlar: ilk 4 + (varsa) son 2; 8 ve altı takımda hepsi en çok 8. */
export function standingsWindow(rows: SportsStandingRow[]): { top: SportsStandingRow[]; bottom: SportsStandingRow[] } {
  const r = [...rows].sort((a, b) => a.rank - b.rank)
  if (r.length <= 8) return { top: r, bottom: [] }
  return { top: r.slice(0, 5), bottom: r.slice(-3) }
}

/** Seçilen maçlardan şablona uygun olanlar (biten / başlamamış), tarih sırasıyla. */
export function matchesForTemplate(id: ScoreTemplateId, ms: ScoreMatch[]): ScoreMatch[] {
  const t = scoreTemplate(id)
  const ok = ms.filter((m) => (t.needs === 'finished' ? isFinished(m) : m.status === 'upcoming'))
  return ok.sort((a, b) => a.kickoff.localeCompare(b.kickoff)).slice(0, t.max)
}

/** Üretimden önce kontrol: Türkçe hata ya da null. */
export function validateScoreSelection(id: ScoreTemplateId, ms: ScoreMatch[], rows: SportsStandingRow[]): string | null {
  const t = scoreTemplate(id)
  const ok = matchesForTemplate(id, ms)
  if (ok.length < t.min) {
    return t.needs === 'finished'
      ? `Bu şablon için en az ${t.min} bitmiş maç seçin`
      : `Bu şablon için en az ${t.min} başlamamış maç seçin`
  }
  if (t.standings === true && rows.length < 4) return 'Bu lig için puan durumu bulunamadı'
  return null
}

const score = (m: ScoreMatch) => `${m.homeGoals}-${m.awayGoals}`
/** Bir maçın seslendirme cümlesi (ek uyumu gerektirmeyen kalıplar). */
export function matchSentence(m: ScoreMatch): string {
  if (m.homeGoals === m.awayGoals) return `${m.homeTeam} ile ${m.awayTeam} ${m.homeGoals}-${m.awayGoals} berabere.`
  const hw = m.homeGoals! > m.awayGoals!
  return hw
    ? `${m.homeTeam}, sahasında ${m.awayTeam} karşısında ${m.homeGoals}-${m.awayGoals} kazandı.`
    : `${m.awayTeam}, deplasmanda ${m.homeTeam} karşısında ${m.awayGoals}-${m.homeGoals} kazandı.`
}
export type ScoreVideoData = {
  template: ScoreTemplateId
  title: string
  dateLabel: string
  leagueName: string
  /** «15. hafta» gibi; bilinmiyorsa boş */
  roundLabel: string
  matches: ScoreMatch[]
  standings: SportsStandingRow[]
  moves: Record<string, number>
}

/** Sahne seslendirmeleri: [açılış, ...sahneler, kapanış]; sahne sırası renderScore ile aynıdır. */
export function scoreNarration(d: ScoreVideoData): { intro: string; scenes: string[]; outro: string } {
  const league = d.leagueName
  const outro = 'Tüm skorlar ve puan durumu nahaber.com skor sayfasında.'
  switch (d.template) {
    case 'gunun_sonuclari': {
      const big = biggestWin(d.matches)
      const lines = d.matches.slice(0, 5).map(matchSentence)
      const rest = d.matches.length > 5 ? [`Diğer sonuçlar ekranda.`] : []
      return { intro: `${d.dateLabel}, günün sonuçları.`, scenes: [[...lines, ...rest, big ? `Günün en farklı skoru ${shortTeam(big.homeTeam)} ${score(big)} ${shortTeam(big.awayTeam)}.` : ''].filter(Boolean).join(' ')], outro }
    }
    case 'skor_kartlari': {
      const st = weekStats(d.matches)
      return { intro: `Gecenin skorları.`, scenes: [...d.matches.map(matchSentence), `${st.matches} maçta ${st.goals} gol atıldı.`], outro }
    }
    case 'hafta_puan': {
      const top = [...d.standings].sort((a, b) => a.rank - b.rank)
      const l = top[0]
      const s2 = top[1]
      const lines = d.matches.slice(0, 4).map(matchSentence)
      return {
        intro: `${league}${d.roundLabel ? ` ${d.roundLabel}` : ''} sonuçları ve puan durumu.`,
        scenes: [lines.join(' ') || 'Haftanın sonuçları ekranda.', l && s2 ? `Zirvede ${l.teamName} ${l.points} puanla yer alıyor. ${s2.teamName} ${s2.points} puanla ikinci.` : 'Puan durumu ekranda.'],
        outro,
      }
    }
    case 'zirve_yarisi': {
      const top = [...d.standings].sort((a, b) => a.rank - b.rank)
      const l = top[0]
      const s2 = top[1]
      if (!l || !s2) return { intro: `${league} zirve yarışı.`, scenes: ['Puan durumu ekranda.'], outro }
      const gap = l.points - s2.points
      return {
        intro: `${league}de zirve yarışı.`,
        scenes: [
          gap === 0
            ? `${l.teamName} ve ${s2.teamName} ${l.points} puanla eşit; averajla ${l.teamName} önde.`
            : `${l.teamName} ${l.points} puanla lider. ${s2.teamName} ${gap} puan geride.`,
        ],
        outro,
      }
    }
    case 'hafta_istatistik': {
      const st = weekStats(d.matches, d.standings)
      const parts = [
        `${st.matches} maçta ${st.goals} gol atıldı, maç başına ${String(st.avg).replace('.', ',')} gol.`,
        `Ev sahipleri ${st.home}, konuk takımlar ${st.away} maç kazandı, ${st.draw} maç berabere bitti.`,
        st.mostGoals ? `En gollü maç ${shortTeam(st.mostGoals.homeTeam)} ${score(st.mostGoals)} ${shortTeam(st.mostGoals.awayTeam)}.` : '',
      ]
      return { intro: `${league}${d.roundLabel ? ` ${d.roundLabel}` : ''}, sayılarla.`, scenes: [parts.filter(Boolean).join(' ')], outro }
    }
    case 'mac_programi': {
      const g = groupByKickoff(d.matches)
      const lines = g.slice(0, 4).map((x) => `Saat ${x.hm}'de ${x.matches.map((m) => `${m.homeTeam} ile ${m.awayTeam}`).join(', ')} karşılaşıyor.`)
      return { intro: `${d.dateLabel}, ${league} maç programı.`, scenes: [lines.join(' ')], outro: 'Sonuçlar maç sonunda nahaber.com skor sayfasında.' }
    }
  }
}

/** Paylaşım açıklaması. */
export function scoreCaption(d: ScoreVideoData): string {
  const head = `${d.title} · ${d.leagueName}${d.roundLabel ? ` · ${d.roundLabel}` : ''} · ${d.dateLabel}`
  let body = ''
  if (d.template === 'mac_programi') body = d.matches.map((m) => `${kickoffHm(m)} ${m.homeTeam} - ${m.awayTeam}`).join('\n')
  else if (d.template === 'zirve_yarisi') body = [...d.standings].sort((a, b) => a.rank - b.rank).slice(0, 5).map((r) => `${r.rank}. ${r.teamName} ${r.points}`).join('\n')
  else body = d.matches.filter(isFinished).map((m) => `${m.homeTeam} ${score(m)} ${m.awayTeam}`).join('\n')
  return [head, body, 'Tüm skorlar: https://www.nahaber.com/skor', '#futbol #skor #NaHaber'].filter(Boolean).join('\n\n')
}
