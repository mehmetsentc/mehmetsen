/**
 * MÜZİK MOTORU (saf; tarayıcıda ve sunucuda aynı sonucu verir): projeye özel alt yapı müziğini sıfırdan besteler ve seslendirir.
 * Kayıt, örnek ya da dış servis kullanılmaz; ücreti ve telifi yoktur. Projede ses dosyası değil küçük bir tarif (`Score`) durur:
 * aynı tarif her yerde aynı müziği üretir, metin ya da süre değişince müzik yeniden hesaplanır.
 */
import type { TextItem } from './editProject'

export const SCORE_MOODS = ['agir', 'arastirma', 'gerilim', 'haber', 'umut', 'enerjik'] as const
export type ScoreMood = (typeof SCORE_MOODS)[number]
export const SCORE_MOOD_LABEL: Record<ScoreMood, string> = { agir: 'Ağır ve sakin', arastirma: 'Araştırma', gerilim: 'Gerilim', haber: 'Haber', umut: 'Umutlu', enerjik: 'Enerjik' }
/** `ms`: müziğin başına göre; `level`: 0 yalın … 3 en dolu */
export interface ScoreMark { ms: number; level: number }
export const SCORE_LEADS = ['piyano', 'yayli', 'gitar', 'elektronik', 'can'] as const
export type ScoreLead = (typeof SCORE_LEADS)[number]
export const SCORE_LEAD_LABEL: Record<ScoreLead, string> = { piyano: 'Piyano', yayli: 'Yaylı', gitar: 'Gitar', elektronik: 'Elektronik', can: 'Çan' }
export interface Score {
  mood: ScoreMood
  seed: number
  marks: ScoreMark[]
  /** ezgiyi çalan ses; yoksa piyano */
  lead?: ScoreLead
  /** tempo çarpanı; yoksa 1 */
  tempo?: number
  /** yoksa tona göre */
  drums?: boolean
  /** kullanıcının yazdığı tarif */
  prompt?: string
}
export const SCORE_PROMPT_MAX = 300
export const SCORE_MARKS_MAX = 60

export function parseScore(raw: unknown): Score | null {
  const o = (raw && typeof raw === 'object' ? raw : null) as Record<string, unknown> | null
  if (!o || !(SCORE_MOODS as readonly unknown[]).includes(o.mood) || !Array.isArray(o.marks)) return null
  const n = (v: unknown, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(0, Math.round(v))) : 0)
  const marks = o.marks.slice(0, SCORE_MARKS_MAX).map((m) => ({ ms: n((m as ScoreMark | null)?.ms, 3_600_000), level: n((m as ScoreMark | null)?.level, 3) })).sort((a, b) => a.ms - b.ms)
  const tempo = typeof o.tempo === 'number' && Number.isFinite(o.tempo) ? Math.round(Math.min(1.5, Math.max(0.6, o.tempo)) * 100) / 100 : 1
  const prompt = typeof o.prompt === 'string' ? o.prompt.trim().slice(0, SCORE_PROMPT_MAX) : ''
  return {
    mood: o.mood as ScoreMood, seed: n(o.seed, 999_999), marks: marks.length ? marks : [{ ms: 0, level: 1 }],
    ...((SCORE_LEADS as readonly unknown[]).includes(o.lead) ? { lead: o.lead as ScoreLead } : {}), ...(tempo !== 1 ? { tempo } : {}),
    ...(typeof o.drums === 'boolean' ? { drums: o.drums } : {}), ...(prompt ? { prompt } : {}),
  }
}

// ── projeden tarif ───────────────────────────────────────────────────────────

const TENSE = /(şüphe|soruştur|tehdit|dolandır|kaçak|sahte|gözaltı|tutukla|patla|saldır|yangın|deprem|kayıp|kaza|iddia|gizli|çelişki|skandal|baskın)/g
const HEAVY = /(öldü|ölüm|hayatını kaybet|cinayet|cenaze|istismar|intihar|şehit|taziye|toprağa verildi)/
const LIVELY = /(şampiyon|galibiyet|\bgol\b|derbi|transfer|turnuva|festival|konser|yarış)/
const WARM = /(başarı|ödül|umut|dayanışma|yardım eli|kurtarıldı|gönüllü|mutlu|kavuştu|açılış)/
const count = (s: string, r: RegExp) => (s.match(new RegExp(r.source, 'g')) ?? []).length

/** Bölümler senaryodan, yoksa yaklaşık 20 saniyelik parçalardan okunur; gerilim sözcükleri arttıkça müzik dolar. */
export function planScore(o: { texts: TextItem[]; parts: Array<{ startMs: number; part: string }>; spoken: string; totalMs: number; grave: boolean; research: boolean; seed: number }): Score {
  const all = `${o.spoken} ${o.texts.map((x) => x.text).join(' ')}`.toLocaleLowerCase('tr')
  const mood: ScoreMood = o.grave || HEAVY.test(all) ? 'agir' : o.research ? 'arastirma' : count(all, LIVELY) >= 2 ? 'enerjik' : count(all, TENSE) >= 3 ? 'gerilim' : count(all, WARM) >= 2 ? 'umut' : 'haber'
  const starts = o.parts.filter((x, i) => !i || x.part !== o.parts[i - 1]!.part).map((x) => x.startMs)
  const cuts = starts.length > 1 ? starts : Array.from({ length: Math.max(1, Math.round(o.totalMs / 20_000)) }, (_, i) => i * 20_000)
  const marks = cuts.slice(0, SCORE_MARKS_MAX - 1).map((from, i): ScoreMark => {
    const to = cuts[i + 1] ?? o.totalMs
    const said = o.texts.filter((x) => x.startMs >= from - 300 && x.startMs < to).map((x) => x.text).join(' ').toLocaleLowerCase('tr')
    const heat = count(said, TENSE) / Math.max(0.5, (to - from) / 20_000)
    // açılış ilgi çeker, son bölüm söner; arası içeriğe göre
    const level = i === cuts.length - 1 && i > 0 ? 1 : i === 0 ? 2 : heat >= 2 ? 3 : heat >= 0.7 || i % 3 === 2 ? 2 : 1
    return { ms: i ? Math.round(from) : 0, level: mood === 'agir' ? Math.max(0, level - 1) : level }
  })
  return { mood, seed: Math.abs(Math.round(o.seed)) % 1_000_000, marks }
}

// ── yazılı tarif ─────────────────────────────────────────────────────────────

const MOOD_WORDS: Array<[ScoreMood, RegExp]> = [
  ['gerilim', /geril|gerg[iı]n|korku|ürkütücü|karanlık|tehlike|aksiyon/], ['agir', /hüzün|üzgün|acıklı|ağır(?!lık| tempo)|\byas\b|matem|dokunaklı|duygusal|dramatik/],
  ['arastirma', /araştırma|gizem|merak|dedektif|belgesel|soruşturma/], ['enerjik', /enerji|coşku|hareketli|dinamik|spor|eğlenceli|dans/],
  ['umut', /umut|mutlu|neşeli|sıcak|pozitif|huzur|ilham/], ['haber', /haber (?:müzi|bülten|jenerik)|bülten|ciddi|kurumsal|resm[iî]/],
]
const LEAD_WORDS: Array<[ScoreLead, RegExp]> = [['piyano', /piyano/], ['yayli', /yaylı|keman|çello|viyolonsel|orkestra|senfoni/], ['gitar', /gitar|akustik|bağlama/], ['elektronik', /elektronik|synth|sentez|tekno|dijital/], ['can', /çan|zil sesi|kutu müzi/]]
/** Bu çalgılar motorda yok; varmış gibi yapılmaz. */
const MISSING = /\b(ney|vokal|şarkı|söz|koro|insan sesi|saz|klarnet|flüt|saksafon|trompet|kanun|ud|zurna|kaval)\b/g
const NO = /^\S*(?:\s+\S+)?\s*(?:olmasın|istemiyorum|kullanma|yok|çıkar|kaldır|olmadan)|^\S*(?:suz|sız|süz|siz)(?=[\s,.;]|$)/

export interface PromptPlan { mood?: ScoreMood; lead?: ScoreLead; tempo?: number; drums?: boolean; /** bölüm düzeyine eklenen */ lift: number; start?: number; end?: number; /** ekranda gösterilen: ne anlaşıldı */ understood: string[]; missing: string[] }
/** Türkçe tarifi okur (ücretsiz, sözcük kuralı). Yalnız motorun gerçekten yapabildiği şeyler anlaşılır. */
export function readPrompt(text: string): PromptPlan {
  const s = ` ${text.toLocaleLowerCase('tr').replace(/\s+/g, ' ').trim()} `
  const out: PromptPlan = { lift: 0, understood: [], missing: [] }
  const find = <T,>(list: Array<[T, RegExp]>) => list.map(([v, r]) => ({ v, m: r.exec(s) })).filter((x) => x.m && !NO.test(s.slice(x.m.index))).sort((a, b) => a.m!.index - b.m!.index)[0]?.v
  out.mood = find(MOOD_WORDS)
  if (out.mood) out.understood.push(`ton: ${SCORE_MOOD_LABEL[out.mood].toLocaleLowerCase('tr')}`)
  out.lead = find(LEAD_WORDS)
  if (out.lead) out.understood.push(`çalgı: ${SCORE_LEAD_LABEL[out.lead].toLocaleLowerCase('tr')}`)
  const drum = /davul|ritim|vurmalı|perküsyon|\bbeat/.exec(s)
  if (drum) {
    out.drums = !NO.test(s.slice(drum.index))
    out.understood.push(out.drums ? 'davullu' : 'davulsuz')
  }
  if (/yavaş(?! yavaş)|ağır tempo|düşük tempo/.test(s)) out.tempo = 0.8
  else if (/hızlı|yüksek tempo|tempolu/.test(s)) out.tempo = 1.2
  if (out.tempo) out.understood.push(out.tempo < 1 ? 'yavaş tempo' : 'hızlı tempo')
  const up = /yüksel|güçlen|artsın|artarak|büyü|coş|yoğun|gerilim/
  const down = /sakin|sön|azal|hafif|yumuşa|sessiz|dingin|yavaşla/
  const at = (place: RegExp): number | undefined => {
    const m = place.exec(s)
    if (!m) return undefined
    const near = s.slice(m.index).split(/[,.;]| sonra | ama /)[0]!
    return up.test(near) ? 3 : down.test(near) ? 0 : undefined
  }
  out.start = at(/ (başta|başlangıç|girişte|açılışta|ilk )/)
  out.end = at(/ (sonda|sonunda|sona doğru|sonlara|finalde|bitişte|kapanışta)/)
  if (out.start !== undefined) out.understood.push(out.start ? 'güçlü başlar' : 'sakin başlar')
  if (out.end !== undefined) out.understood.push(out.end ? 'sonda yükselir' : 'sonda söner')
  if (out.start === undefined && out.end === undefined) {
    if (/sakin|hafif|yumuşak|dingin|sade|fonda/.test(s)) (out.lift = -1), out.understood.push('sakin')
    else if (/yoğun|güçlü|epik|büyük|coşku/.test(s)) (out.lift = 1), out.understood.push('yoğun')
  }
  out.missing = [...new Set([...s.matchAll(MISSING)].filter((m) => !NO.test(s.slice(m.index!))).map((m) => m[1]!))]
  return out
}
/** Tarifi projeden okunan besteye uygular; bölümlerin yeri değişmez. */
export function applyPrompt(s: Score, text: string): Score {
  const p = readPrompt(text)
  const clamp = (n: number) => Math.min(3, Math.max(0, n))
  const last = s.marks.length - 1
  const marks = s.marks.map((m, i) => ({ ...m, level: i === 0 && p.start !== undefined ? p.start : i === last && p.end !== undefined ? p.end : clamp(m.level + p.lift) }))
  return { mood: p.mood ?? s.mood, seed: s.seed, marks, ...(p.lead ? { lead: p.lead } : {}), ...(p.tempo ? { tempo: p.tempo } : {}), ...(p.drums !== undefined ? { drums: p.drums } : {}), ...(text.trim() ? { prompt: text.trim().slice(0, SCORE_PROMPT_MAX) } : {}) }
}

// ── beste ────────────────────────────────────────────────────────────────────

const rng = (seed: number) => {
  let a = (seed + 1) * 0x9e3779b1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const MAJOR = [0, 2, 4, 5, 7, 9, 11]
interface Style { bpm: number; scale: number[]; roots: number[]; /** dizideki basamaklar */ chords: number[][]; bright: number; drums: boolean; steps: number }
const STYLE: Record<ScoreMood, Style> = {
  agir: { bpm: 58, scale: MINOR, roots: [45, 47, 50], chords: [[0, 5, 3, 4], [0, 3, 5, 0], [0, 5, 2, 6]], bright: 0.35, drums: false, steps: 2 },
  arastirma: { bpm: 84, scale: MINOR, roots: [45, 47, 48], chords: [[0, 0, 5, 6], [0, 3, 0, 4], [0, 5, 3, 6]], bright: 0.55, drums: true, steps: 8 },
  gerilim: { bpm: 96, scale: MINOR, roots: [43, 45, 46], chords: [[0, 0, 1, 0], [0, 5, 1, 4], [0, 0, 5, 4]], bright: 0.6, drums: true, steps: 8 },
  haber: { bpm: 104, scale: MINOR, roots: [45, 48, 50], chords: [[0, 5, 2, 6], [0, 6, 5, 6], [0, 2, 5, 6]], bright: 0.7, drums: true, steps: 8 },
  umut: { bpm: 88, scale: MAJOR, roots: [48, 50, 53], chords: [[0, 4, 5, 3], [0, 3, 0, 4], [3, 0, 4, 5]], bright: 0.75, drums: false, steps: 4 },
  enerjik: { bpm: 122, scale: MAJOR, roots: [45, 48, 50], chords: [[5, 3, 0, 4], [0, 4, 5, 3], [0, 5, 3, 4]], bright: 0.9, drums: true, steps: 8 },
}
type Voice = 'pad' | 'pluck' | 'bass' | 'lead' | 'kick' | 'hat'
interface Note { at: number; len: number; hz: number; gain: number; pan: number; voice: Voice }
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export function levelAt(s: Score, ms: number): number {
  let l = s.marks[0]?.level ?? 1
  for (const m of s.marks) if (m.ms <= ms) l = m.level
  return l
}

/** Bütün notalar (saniye). Katmanlar yoğunlukla açılır: 0 zemin, 1 seyrek ezgi, 2 yürüyen bas ve arpej, 3 vurmalı ve üst ezgi. */
export function composeScore(s: Score, totalMs: number): Note[] {
  const st = STYLE[s.mood]
  const r = rng(s.seed)
  const pick = <T,>(x: T[]) => x[Math.floor(r() * x.length)]!
  const root = pick(st.roots)
  const chords = pick(st.chords)
  const other = pick(st.chords)
  const beat = 60 / (st.bpm * (s.tempo ?? 1))
  const drums = s.drums ?? st.drums
  const bar = beat * 4
  const end = totalMs / 1000
  const tone = (step: number, octave: number) => root + octave * 12 + st.scale[((step % 7) + 7) % 7]! + 12 * Math.floor(step / 7)
  // ezgi kalıbı bir kez kurulur, küçük değişikliklerle yinelenir: tanınır bir tema oluşur
  const theme = Array.from({ length: 8 }, () => ({ step: pick([0, 2, 4, 4, 7, 9]), on: r() }))
  const notes: Note[] = []
  for (let b = 0; b * bar < end; b++) {
    const t = b * bar
    const level = levelAt(s, (t + bar / 2) * 1000)
    const rise = levelAt(s, (t + bar * 1.5) * 1000) > level
    const line = Math.floor(b / 8) % 2 ? other : chords
    const c = line[b % 4]!
    // zemin: her ölçüde akor, bir sonrakiyle örtüşür
    ;[0, 2, 4].forEach((k, i) => notes.push({ at: t, len: bar + 1.4, hz: hz(tone(c + k, 1)), gain: 0.1 + level * 0.012, pan: (i - 1) * 0.55, voice: 'pad' }))
    notes.push({ at: t, len: bar + 0.6, hz: hz(tone(c, -1)), gain: 0.16, pan: 0, voice: 'bass' })
    if (level >= 1) {
      const sparse = level === 1 ? 0.45 : 0.75
      theme.forEach((n, i) => {
        if (i % Math.max(1, 8 / st.steps) || n.on > sparse) return
        const twist = b % 4 === 3 && i > 5 ? 1 : 0
        notes.push({ at: t + i * beat * 0.5 + r() * 0.012, len: 1.6 + (level === 1 ? 1 : 0), hz: hz(tone(c + n.step + twist, 2)), gain: (i % 4 ? 0.075 : 0.11) * (0.85 + r() * 0.3), pan: i % 2 ? 0.45 : -0.45, voice: 'pluck' })
      })
    }
    if (level >= 2) for (let i = 0; i < 4; i++) if (st.steps >= 4 || i % 2 === 0) notes.push({ at: t + i * beat, len: beat * 0.9, hz: hz(tone(i === 3 && b % 2 ? c + 4 : c, 0)), gain: 0.1, pan: 0, voice: 'bass' })
    if (level >= 3) notes.push({ at: t, len: bar + 0.8, hz: hz(tone(c + (b % 2 ? 4 : 7), 2)), gain: 0.055, pan: 0.2, voice: 'lead' })
    if (drums && level >= (s.drums ? 1 : 2)) {
      for (let i = 0; i < 4; i++) if (level >= 3 || i % 2 === 0) notes.push({ at: t + i * beat, len: 0.4, hz: 48, gain: level >= 3 ? 0.3 : 0.2, pan: 0, voice: 'kick' })
      for (let i = 0; i < 8; i++) if (i % 2 || level >= 3) notes.push({ at: t + i * beat * 0.5, len: 0.09, hz: 1 + b * 8 + i, gain: i % 2 ? 0.045 : 0.025, pan: 0.3, voice: 'hat' })
    }
    // yeni bölüme çıkarken son vuruşta yükselen üç nota
    if (rise && level >= 1) [0, 2, 4].forEach((k, i) => notes.push({ at: t + bar - beat + (i * beat) / 3, len: 1.2, hz: hz(tone(c + k, 2)), gain: 0.09, pan: (i - 1) * 0.3, voice: 'pluck' }))
  }
  return notes
}

// ── ses ──────────────────────────────────────────────────────────────────────

const TABLE = 4096
const table = (partials: number[]) => {
  const t = new Float32Array(TABLE + 1)
  for (let i = 0; i <= TABLE; i++) partials.forEach((g, k) => (t[i]! += g * Math.sin((2 * Math.PI * (k + 1) * i) / TABLE)))
  return t
}
const ENV: Record<Voice, { attack: number; release: number; decay: number }> = {
  pad: { attack: 1.1, release: 1.3, decay: 0 }, pluck: { attack: 0.004, release: 0.15, decay: 3.2 }, bass: { attack: 0.02, release: 0.25, decay: 0.5 },
  lead: { attack: 0.5, release: 0.8, decay: 0 }, kick: { attack: 0.002, release: 0.08, decay: 9 }, hat: { attack: 0.001, release: 0.02, decay: 45 },
}

/** Ezgi çalgısı: tınısı (harmonikler) ve sönümü. Gerçek çalgı kaydı değildir. */
const LEAD: Record<ScoreLead, { partials: number[]; env: { attack: number; release: number; decay: number }; wide: boolean }> = {
  piyano: { partials: [1, 0.5, 0.22, 0.14, 0.05, 0.04], env: ENV.pluck, wide: false },
  yayli: { partials: [0.8, 0.45, 0.35, 0.22, 0.16, 0.1, 0.07], env: { attack: 0.22, release: 0.7, decay: 0.5 }, wide: true },
  gitar: { partials: [0.9, 0.7, 0.5, 0.3, 0.22, 0.12, 0.1, 0.06], env: { attack: 0.002, release: 0.1, decay: 4.6 }, wide: false },
  elektronik: { partials: [0.8, 0, 0.35, 0, 0.2, 0, 0.13], env: { attack: 0.008, release: 0.2, decay: 2.4 }, wide: true },
  can: { partials: [0.9, 0.05, 0, 0.4, 0, 0, 0.18], env: { attack: 0.002, release: 0.4, decay: 2.2 }, wide: false },
}

/** Müziği bloklar hâlinde üretir (16 bit, iki kanal iç içe). Bellek süreyle büyümez; çağıran bloklar arasında soluklanabilir. */
export function* scoreBlocks(s: Score, totalMs: number, rate: number, blockSec = 2): Generator<Int16Array> {
  const bright = STYLE[s.mood].bright
  const lead = LEAD[s.lead ?? 'piyano']
  const env = { ...ENV, pluck: lead.env }
  const tables: Partial<Record<Voice, Float32Array>> = {
    pad: table([1, 0.42 * bright, 0.3 * bright, 0.12 * bright, 0.08 * bright]), pluck: table(lead.partials.map((g, i) => (i ? g * (0.4 + bright * 0.6) : g))),
    bass: table([1, 0.35, 0.1]), lead: table([1, 0.25, 0.3 * bright, 0.08, 0.1 * bright]),
  }
  const notes = composeScore(s, totalMs).sort((a, b) => a.at - b.at)
  const total = Math.ceil((totalMs / 1000) * rate)
  const size = Math.round(blockSec * rate)
  const longest = Math.max(1, ...notes.map((n) => n.len))
  // oda yankısı: birbirine bağlı dört gecikme hattı
  const lines = [0.0297, 0.0371, 0.0411, 0.0437].map((x) => ({ buf: new Float32Array(Math.round(x * rate)), at: 0, low: 0 }))
  let first = 0
  for (let from = 0; from < total; from += size) {
    const n = Math.min(size, total - from)
    const L = new Float32Array(n)
    const R = new Float32Array(n)
    const t0 = from / rate
    while (first < notes.length && notes[first]!.at < t0 - longest) first++
    for (let k = first; k < notes.length; k++) {
      const v = notes[k]!
      if (v.at >= t0 + n / rate) break
      if (v.at + v.len <= t0) continue
      const start = Math.round(v.at * rate)
      const stop = start + Math.round(v.len * rate)
      const e = env[v.voice]
      const gl = v.gain * Math.cos(((v.pan + 1) * Math.PI) / 4)
      const gr = v.gain * Math.sin(((v.pan + 1) * Math.PI) / 4)
      const tab = tables[v.voice]
      const wide = v.voice === 'pad' || v.voice === 'lead' || (v.voice === 'pluck' && lead.wide) ? 1.0035 : 0
      const fall = Math.exp(-e.decay / rate)
      const a = Math.max(from, start)
      let decay = Math.exp((-e.decay * (a - start)) / rate)
      for (let i = a; i < Math.min(from + n, stop); i++) {
        const age = (i - start) / rate
        const left = (stop - i) / rate
        const g = decay * Math.min(1, age / e.attack) * Math.min(1, left / e.release)
        decay *= fall
        let x: number
        if (tab) {
          const ph = (age * v.hz) % 1
          x = tab[(ph * TABLE) | 0]!
          if (wide) x = 0.6 * (x + tab[(((age * v.hz * wide) % 1) * TABLE) | 0]!)
        } else if (v.voice === 'kick') x = Math.sin(2 * Math.PI * (v.hz * age + 5 * (1 - Math.exp(-age * 22))))
        else {
          let noise = Math.imul(i ^ 0x5bd1e995, 0x27d4eb2d)
          noise = Math.imul(noise ^ (noise >>> 15), 0x85ebca6b)
          noise ^= noise >>> 13
          x = noise / 2147483648
        }
        L[i - from]! += x * g * gl
        R[i - from]! += x * g * gr
      }
    }
    const out = new Int16Array(n * 2)
    for (let i = 0; i < n; i++) {
      const dry = (L[i]! + R[i]!) * 0.28
      let sum = 0
      const o = lines.map((l) => {
        const y = l.buf[l.at]!
        l.low += (y - l.low) * 0.35
        sum += l.low
        return l.low
      })
      lines.forEach((l, q) => {
        l.buf[l.at] = dry + 0.82 * (o[q]! - sum * 0.5)
        l.at = (l.at + 1) % l.buf.length
      })
      out[i * 2] = Math.tanh((L[i]! + (o[0]! + o[2]!) * 0.35) * 1.15) * 32000
      out[i * 2 + 1] = Math.tanh((R[i]! + (o[1]! + o[3]!) * 0.35) * 1.15) * 32000
    }
    yield out
  }
}

export function wavHeader(samples: number, rate: number): Uint8Array {
  const b = new Uint8Array(44)
  const v = new DataView(b.buffer)
  const put = (at: number, s: string) => [...s].forEach((c, i) => (b[at + i] = c.charCodeAt(0)))
  const bytes = samples * 4
  put(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, bytes, true)
  return b
}
export const scoreSamples = (totalMs: number, rate: number) => Math.ceil((totalMs / 1000) * rate)
