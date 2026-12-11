import { describe, expect, it } from 'vitest'
import type { SportsStandingRow } from './types'
import {
  SCORE_TEMPLATES, bigMatchNote, biggestWin, groupByKickoff, isScoreTemplate, kickoffHm, matchSentence, matchesForTemplate,
  rankMoves, scoreCaption, scoreNarration, standingsSnapshot, standingsWindow, teamCode, validateScoreSelection, weekStats,
  type ScoreMatch,
} from './scoreVideo'

const m = (id: string, home: string, away: string, hg: number | null, ag: number | null, kickoff = '2026-12-10T17:00:00Z', status: ScoreMatch['status'] = 'finished'): ScoreMatch => ({
  id, leagueId: '203', leagueName: 'Süper Lig', kickoff, dateYmd: '2026-12-10', status,
  homeTeam: home, homeLogo: '', awayTeam: away, awayLogo: '', homeGoals: hg, awayGoals: ag,
})
const row = (rank: number, teamName: string, points: number): SportsStandingRow => ({
  rank, teamId: String(rank), teamName, teamLogo: '', played: 15, won: 0, draw: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points,
})

const ms = [
  m('1', 'Kartalspor', 'Demirgücü', 3, 1),
  m('2', 'Yeşilvadi', 'Liman SK', 5, 0),
  m('3', 'Güneşspor', 'Kuzey FK', 1, 1),
  m('4', 'Bayırspor', 'Ova Gücü', 0, 2),
  m('5', 'Deniz FK', 'Kartalspor', null, null, '2026-12-10T17:45:00Z', 'upcoming'),
]
const rows = [row(1, 'Kartalspor', 35), row(2, 'Yeşilvadi', 34), row(3, 'Demirgücü', 29), row(4, 'Güneşspor', 25), row(5, 'Ova Gücü', 23),
  row(6, 'Kuzey FK', 20), row(7, 'Deniz FK', 19), row(8, 'X', 15), row(9, 'Y', 14), row(10, 'Z', 12), row(11, 'Bayırspor', 10), row(12, 'Liman SK', 9)]

describe('skor videoları — saf hesaplar', () => {
  it('altı şablon tanımlı', () => {
    expect(SCORE_TEMPLATES.map((t) => t.id)).toHaveLength(6)
    expect(isScoreTemplate('zirve_yarisi')).toBe(true)
    expect(isScoreTemplate('yok')).toBe(false)
  })
  it('takım kodu', () => {
    expect(teamCode('Kartalspor')).toBe('KAR')
    expect(teamCode('Ova Gücü')).toBe('OG')
    expect(teamCode('Liman SK')).toBe('LİM')
  })
  it('İstanbul saati', () => expect(kickoffHm({ kickoff: '2026-12-10T17:45:00Z' })).toBe('20:45'))
  it('en farklı skor ve hafta istatistiği', () => {
    expect(biggestWin(ms)?.id).toBe('2')
    const s = weekStats(ms, rows)
    expect(s).toMatchObject({ matches: 4, goals: 13, home: 2, away: 1, draw: 1, goalless: 0 })
    expect(s.mostGoals?.id).toBe('2')
    // Ova Gücü (5.) Bayırspor'u (11.) yendi: 6 sıra fark → sürpriz değil (alttaki kazanmalı); deplasman galibiyeti seçilir
    expect(s.surprise?.match.id).toBe('4')
  })
  it('alttaki takım üsttekini yenerse sürpriz', () => {
    const s = weekStats([m('9', 'Kartalspor', 'Liman SK', 0, 1)], rows)
    expect(s.surprise?.why).toContain('Liman SK (12.)')
  })
  it('şablona göre maç süzme ve doğrulama', () => {
    expect(matchesForTemplate('gunun_sonuclari', ms).map((x) => x.id)).toEqual(['1', '2', '3', '4'])
    expect(matchesForTemplate('mac_programi', ms).map((x) => x.id)).toEqual(['5'])
    expect(validateScoreSelection('hafta_puan', ms, [])).toBe('Bu lig için puan durumu bulunamadı')
    expect(validateScoreSelection('skor_kartlari', ms.slice(0, 1), [])).toContain('en az 2')
    expect(validateScoreSelection('gunun_sonuclari', ms, [])).toBeNull()
  })
  it('derbi notu ve saat grupları', () => {
    expect(bigMatchNote(m('x', 'Kartalspor', 'Demirgücü', null, null), rows)).toBe('1. ile 3. karşı karşıya, fark 6 puan')
    expect(bigMatchNote(m('x', 'Liman SK', 'Bayırspor', null, null), rows)).toBeNull()
    const g = groupByKickoff([ms[4]!, m('6', 'A', 'B', null, null, '2026-12-10T17:45:00Z', 'upcoming'), m('7', 'C', 'D', null, null, '2026-12-10T14:00:00Z', 'upcoming')])
    expect(g.map((x) => [x.hm, x.matches.length])).toEqual([['17:00', 1], ['20:45', 2]])
  })
  it('sıra değişimi ve tablo penceresi', () => {
    const prev = standingsSnapshot([row(1, 'Yeşilvadi', 33), row(2, 'Kartalspor', 32)])
    const mv = rankMoves(rows, prev)
    expect(mv['Kartalspor']).toBe(1)
    expect(mv['Yeşilvadi']).toBe(-1)
    expect(mv['Demirgücü']).toBe(0)
    const w = standingsWindow(rows)
    expect(w.top.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5])
    expect(w.bottom.map((r) => r.rank)).toEqual([10, 11, 12])
  })
  it('seslendirme yalnız sayılardan', () => {
    expect(matchSentence(ms[0]!)).toBe('Kartalspor, sahasında Demirgücü karşısında 3-1 kazandı.')
    expect(matchSentence(ms[3]!)).toBe('Ova Gücü, deplasmanda Bayırspor karşısında 2-0 kazandı.')
    expect(matchSentence(ms[2]!)).toBe('Güneşspor ile Kuzey FK 1-1 berabere.')
    const base = { title: 'Zirve yarışı', dateLabel: '10 Aralık', leagueName: 'Süper Lig', roundLabel: '15. hafta', matches: ms.slice(0, 4), standings: rows, moves: {} }
    expect(scoreNarration({ ...base, template: 'zirve_yarisi' }).scenes[0]).toBe('Kartalspor 35 puanla lider. Yeşilvadi 1 puan geride.')
    expect(scoreNarration({ ...base, template: 'skor_kartlari' }).scenes).toHaveLength(5)
    expect(scoreNarration({ ...base, template: 'hafta_istatistik' }).scenes[0]).toContain('4 maçta 13 gol')
    expect(scoreCaption({ ...base, template: 'gunun_sonuclari' })).toContain('Yeşilvadi 5-0 Liman SK')
  })
})
