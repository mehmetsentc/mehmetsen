/**
 * DÜNYA ŞABLONLARI (Aralık 2026) — haber metninden şablonların çiplerine giden bilgiler (saf, I/O yok):
 *  • Küre              — ülke, şehir (metinde geçerse), İstanbul'a kuş uçuşu uzaklık
 *  • Canlı Bağlantı    — şehir / ülke, oranın yerel saati ve Türkiye saati (IANA saat dilimi, yaz saati dahil)
 *  • Zirve             — iki taraf (ilk iki farklı ülke), yer, tarih, tür (zirve / anlaşma / görüşme)
 *  • Neler Biliyoruz   — metinden en fazla üç kısa cümle
 *  • Türkiye'ye Etkisi — Türkiye'yi anan cümle (yoksa kart çizilmez)
 *  • Kriz Masası       — bölge adı, metindeki kelimelere göre gerilim seviyesi (1–5)
 * Uydurma bilgi üretilmez: metinde olmayan çip gösterilmez. Ülke adı ancak özel ad gibi geçerse
 * (ardından boşluk, noktalama ya da kesme işareti) tanınır: «Çin'de» evet, «Çinko» hayır.
 */
import { maskInnerDots, unmaskDots } from '@/lib/text/sentenceDots'
import { dateOf } from './kulturFacts'

type Country = { name: string; short?: string; capital: string; lat: number; lon: number; tz: string; aliases?: string[] }

/** Türkçe ülke adı → başkent, konum, saat dilimi. */
export const COUNTRIES: Country[] = [
  { name: 'Türkiye', capital: 'Ankara', lat: 39.93, lon: 32.86, tz: 'Europe/Istanbul' },
  { name: 'ABD', capital: 'Washington', lat: 38.9, lon: -77.04, tz: 'America/New_York', aliases: ['Amerika Birleşik Devletleri', 'Amerika'] },
  { name: 'Kanada', capital: 'Ottawa', lat: 45.42, lon: -75.7, tz: 'America/Toronto' },
  { name: 'Meksika', capital: 'Meksiko', lat: 19.43, lon: -99.13, tz: 'America/Mexico_City' },
  { name: 'Brezilya', capital: 'Brasilia', lat: -15.79, lon: -47.88, tz: 'America/Sao_Paulo' },
  { name: 'Arjantin', capital: 'Buenos Aires', lat: -34.6, lon: -58.38, tz: 'America/Argentina/Buenos_Aires' },
  { name: 'Şili', capital: 'Santiago', lat: -33.45, lon: -70.67, tz: 'America/Santiago' },
  { name: 'Kolombiya', capital: 'Bogota', lat: 4.71, lon: -74.07, tz: 'America/Bogota' },
  { name: 'Venezuela', capital: 'Karakas', lat: 10.48, lon: -66.9, tz: 'America/Caracas' },
  { name: 'Küba', capital: 'Havana', lat: 23.11, lon: -82.37, tz: 'America/Havana' },
  { name: 'İngiltere', capital: 'Londra', lat: 51.51, lon: -0.13, tz: 'Europe/London', aliases: ['Birleşik Krallık'] },
  { name: 'İrlanda', capital: 'Dublin', lat: 53.35, lon: -6.26, tz: 'Europe/Dublin' },
  { name: 'Fransa', capital: 'Paris', lat: 48.86, lon: 2.35, tz: 'Europe/Paris' },
  { name: 'Almanya', capital: 'Berlin', lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' },
  { name: 'İtalya', capital: 'Roma', lat: 41.9, lon: 12.5, tz: 'Europe/Rome' },
  { name: 'İspanya', capital: 'Madrid', lat: 40.42, lon: -3.7, tz: 'Europe/Madrid' },
  { name: 'Portekiz', capital: 'Lizbon', lat: 38.72, lon: -9.14, tz: 'Europe/Lisbon' },
  { name: 'Hollanda', capital: 'Amsterdam', lat: 52.37, lon: 4.9, tz: 'Europe/Amsterdam' },
  { name: 'Belçika', capital: 'Brüksel', lat: 50.85, lon: 4.35, tz: 'Europe/Brussels' },
  { name: 'İsviçre', capital: 'Bern', lat: 46.95, lon: 7.45, tz: 'Europe/Zurich' },
  { name: 'Avusturya', capital: 'Viyana', lat: 48.21, lon: 16.37, tz: 'Europe/Vienna' },
  { name: 'İsveç', capital: 'Stockholm', lat: 59.33, lon: 18.07, tz: 'Europe/Stockholm' },
  { name: 'Norveç', capital: 'Oslo', lat: 59.91, lon: 10.75, tz: 'Europe/Oslo' },
  { name: 'Danimarka', capital: 'Kopenhag', lat: 55.68, lon: 12.57, tz: 'Europe/Copenhagen' },
  { name: 'Finlandiya', capital: 'Helsinki', lat: 60.17, lon: 24.94, tz: 'Europe/Helsinki' },
  { name: 'Polonya', capital: 'Varşova', lat: 52.23, lon: 21.01, tz: 'Europe/Warsaw' },
  { name: 'Macaristan', capital: 'Budapeşte', lat: 47.5, lon: 19.04, tz: 'Europe/Budapest' },
  { name: 'Romanya', capital: 'Bükreş', lat: 44.43, lon: 26.1, tz: 'Europe/Bucharest' },
  { name: 'Bulgaristan', capital: 'Sofya', lat: 42.7, lon: 23.32, tz: 'Europe/Sofia' },
  { name: 'Yunanistan', capital: 'Atina', lat: 37.98, lon: 23.73, tz: 'Europe/Athens' },
  { name: 'Sırbistan', capital: 'Belgrad', lat: 44.79, lon: 20.45, tz: 'Europe/Belgrade' },
  { name: 'Bosna-Hersek', capital: 'Saraybosna', lat: 43.86, lon: 18.41, tz: 'Europe/Sarajevo', aliases: ['Bosna Hersek'] },
  { name: 'Kosova', capital: 'Priştine', lat: 42.66, lon: 21.17, tz: 'Europe/Belgrade' },
  { name: 'Arnavutluk', capital: 'Tiran', lat: 41.33, lon: 19.82, tz: 'Europe/Tirane' },
  { name: 'Ukrayna', capital: 'Kiev', lat: 50.45, lon: 30.52, tz: 'Europe/Kyiv' },
  { name: 'Rusya', capital: 'Moskova', lat: 55.76, lon: 37.62, tz: 'Europe/Moscow' },
  { name: 'Gürcistan', capital: 'Tiflis', lat: 41.72, lon: 44.79, tz: 'Asia/Tbilisi' },
  { name: 'Azerbaycan', capital: 'Bakü', lat: 40.41, lon: 49.87, tz: 'Asia/Baku' },
  { name: 'Ermenistan', capital: 'Erivan', lat: 40.18, lon: 44.51, tz: 'Asia/Yerevan' },
  { name: 'Kazakistan', capital: 'Astana', lat: 51.17, lon: 71.45, tz: 'Asia/Almaty' },
  { name: 'Özbekistan', capital: 'Taşkent', lat: 41.3, lon: 69.24, tz: 'Asia/Tashkent' },
  { name: 'İran', capital: 'Tahran', lat: 35.69, lon: 51.39, tz: 'Asia/Tehran' },
  { name: 'Irak', capital: 'Bağdat', lat: 33.31, lon: 44.37, tz: 'Asia/Baghdad' },
  { name: 'Suriye', capital: 'Şam', lat: 33.51, lon: 36.28, tz: 'Asia/Damascus' },
  { name: 'Lübnan', capital: 'Beyrut', lat: 33.89, lon: 35.5, tz: 'Asia/Beirut' },
  { name: 'İsrail', capital: 'Tel Aviv', lat: 32.09, lon: 34.78, tz: 'Asia/Jerusalem' },
  { name: 'Filistin', capital: 'Ramallah', lat: 31.9, lon: 35.2, tz: 'Asia/Hebron' },
  { name: 'Ürdün', capital: 'Amman', lat: 31.95, lon: 35.93, tz: 'Asia/Amman' },
  { name: 'Suudi Arabistan', short: 'S. ARABİSTAN', capital: 'Riyad', lat: 24.71, lon: 46.68, tz: 'Asia/Riyadh' },
  { name: 'Birleşik Arap Emirlikleri', short: 'BAE', capital: 'Abu Dabi', lat: 24.45, lon: 54.38, tz: 'Asia/Dubai', aliases: ['BAE'] },
  { name: 'Katar', capital: 'Doha', lat: 25.29, lon: 51.53, tz: 'Asia/Qatar' },
  { name: 'Kuveyt', capital: 'Kuveyt', lat: 29.38, lon: 47.99, tz: 'Asia/Kuwait' },
  { name: 'Yemen', capital: 'Sana', lat: 15.37, lon: 44.19, tz: 'Asia/Aden' },
  { name: 'Mısır', capital: 'Kahire', lat: 30.04, lon: 31.24, tz: 'Africa/Cairo' },
  { name: 'Libya', capital: 'Trablus', lat: 32.89, lon: 13.19, tz: 'Africa/Tripoli' },
  { name: 'Tunus', capital: 'Tunus', lat: 36.81, lon: 10.18, tz: 'Africa/Tunis' },
  { name: 'Cezayir', capital: 'Cezayir', lat: 36.75, lon: 3.06, tz: 'Africa/Algiers' },
  { name: 'Fas', capital: 'Rabat', lat: 34.02, lon: -6.84, tz: 'Africa/Casablanca' },
  { name: 'Sudan', capital: 'Hartum', lat: 15.5, lon: 32.56, tz: 'Africa/Khartoum' },
  { name: 'Etiyopya', capital: 'Addis Ababa', lat: 9.03, lon: 38.74, tz: 'Africa/Addis_Ababa' },
  { name: 'Somali', capital: 'Mogadişu', lat: 2.05, lon: 45.32, tz: 'Africa/Mogadishu' },
  { name: 'Kenya', capital: 'Nairobi', lat: -1.29, lon: 36.82, tz: 'Africa/Nairobi' },
  { name: 'Nijerya', capital: 'Abuja', lat: 9.08, lon: 7.4, tz: 'Africa/Lagos' },
  { name: 'Güney Afrika', short: 'G. AFRİKA', capital: 'Pretorya', lat: -25.75, lon: 28.19, tz: 'Africa/Johannesburg' },
  { name: 'Afganistan', capital: 'Kabil', lat: 34.53, lon: 69.17, tz: 'Asia/Kabul' },
  { name: 'Pakistan', capital: 'İslamabad', lat: 33.68, lon: 73.05, tz: 'Asia/Karachi' },
  { name: 'Hindistan', capital: 'Yeni Delhi', lat: 28.61, lon: 77.21, tz: 'Asia/Kolkata' },
  { name: 'Bangladeş', capital: 'Dakka', lat: 23.81, lon: 90.41, tz: 'Asia/Dhaka' },
  { name: 'Çin', capital: 'Pekin', lat: 39.9, lon: 116.4, tz: 'Asia/Shanghai' },
  { name: 'Tayvan', capital: 'Taipei', lat: 25.03, lon: 121.57, tz: 'Asia/Taipei' },
  { name: 'Japonya', capital: 'Tokyo', lat: 35.68, lon: 139.69, tz: 'Asia/Tokyo' },
  { name: 'Güney Kore', short: 'G. KORE', capital: 'Seul', lat: 37.57, lon: 126.98, tz: 'Asia/Seoul' },
  { name: 'Kuzey Kore', short: 'K. KORE', capital: 'Pyongyang', lat: 39.04, lon: 125.76, tz: 'Asia/Pyongyang' },
  { name: 'Endonezya', capital: 'Cakarta', lat: -6.21, lon: 106.85, tz: 'Asia/Jakarta' },
  { name: 'Malezya', capital: 'Kuala Lumpur', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' },
  { name: 'Filipinler', capital: 'Manila', lat: 14.6, lon: 120.98, tz: 'Asia/Manila' },
  { name: 'Tayland', capital: 'Bangkok', lat: 13.76, lon: 100.5, tz: 'Asia/Bangkok' },
  { name: 'Vietnam', capital: 'Hanoi', lat: 21.03, lon: 105.85, tz: 'Asia/Ho_Chi_Minh' },
  { name: 'Avustralya', capital: 'Canberra', lat: -35.28, lon: 149.13, tz: 'Australia/Sydney' },
  { name: 'Yeni Zelanda', short: 'Y. ZELANDA', capital: 'Wellington', lat: -41.29, lon: 174.78, tz: 'Pacific/Auckland' },
  { name: 'KKTC', capital: 'Lefkoşa', lat: 35.19, lon: 33.36, tz: 'Asia/Nicosia', aliases: ['Kuzey Kıbrıs Türk Cumhuriyeti'] },
  { name: 'Güney Kıbrıs', short: 'G. KIBRIS', capital: 'Lefkoşa', lat: 35.17, lon: 33.36, tz: 'Asia/Nicosia', aliases: ['Kıbrıs Rum Yönetimi'] },
]

/** Başkent dışı büyük şehirler (metinde geçerse yer olarak o şehir kullanılır). */
const CITIES: Array<{ name: string; country: string; lat: number; lon: number }> = [
  { name: 'New York', country: 'ABD', lat: 40.71, lon: -74.01 },
  { name: 'Los Angeles', country: 'ABD', lat: 34.05, lon: -118.24 },
  { name: 'Chicago', country: 'ABD', lat: 41.88, lon: -87.63 },
  { name: 'Miami', country: 'ABD', lat: 25.76, lon: -80.19 },
  { name: 'Toronto', country: 'Kanada', lat: 43.65, lon: -79.38 },
  { name: 'Rio de Janeiro', country: 'Brezilya', lat: -22.91, lon: -43.17 },
  { name: 'Münih', country: 'Almanya', lat: 48.14, lon: 11.58 },
  { name: 'Frankfurt', country: 'Almanya', lat: 50.11, lon: 8.68 },
  { name: 'Hamburg', country: 'Almanya', lat: 53.55, lon: 9.99 },
  { name: 'Köln', country: 'Almanya', lat: 50.94, lon: 6.96 },
  { name: 'Marsilya', country: 'Fransa', lat: 43.3, lon: 5.37 },
  { name: 'Lyon', country: 'Fransa', lat: 45.76, lon: 4.84 },
  { name: 'Milano', country: 'İtalya', lat: 45.46, lon: 9.19 },
  { name: 'Napoli', country: 'İtalya', lat: 40.85, lon: 14.27 },
  { name: 'Barselona', country: 'İspanya', lat: 41.39, lon: 2.17 },
  { name: 'Manchester', country: 'İngiltere', lat: 53.48, lon: -2.24 },
  { name: 'Cenevre', country: 'İsviçre', lat: 46.2, lon: 6.14 },
  { name: 'Zürih', country: 'İsviçre', lat: 47.38, lon: 8.54 },
  { name: 'Selanik', country: 'Yunanistan', lat: 40.64, lon: 22.94 },
  { name: 'Sankt Petersburg', country: 'Rusya', lat: 59.93, lon: 30.36 },
  { name: 'Harkov', country: 'Ukrayna', lat: 49.99, lon: 36.23 },
  { name: 'Odessa', country: 'Ukrayna', lat: 46.48, lon: 30.72 },
  { name: 'Tebriz', country: 'İran', lat: 38.08, lon: 46.29 },
  { name: 'Halep', country: 'Suriye', lat: 36.2, lon: 37.13 },
  { name: 'İdlib', country: 'Suriye', lat: 35.93, lon: 36.63 },
  { name: 'Musul', country: 'Irak', lat: 36.34, lon: 43.13 },
  { name: 'Erbil', country: 'Irak', lat: 36.19, lon: 44.01 },
  { name: 'Kerkük', country: 'Irak', lat: 35.47, lon: 44.39 },
  { name: 'Kudüs', country: 'İsrail', lat: 31.77, lon: 35.21 },
  { name: 'Gazze', country: 'Filistin', lat: 31.5, lon: 34.47 },
  { name: 'Cidde', country: 'Suudi Arabistan', lat: 21.49, lon: 39.19 },
  { name: 'Mekke', country: 'Suudi Arabistan', lat: 21.39, lon: 39.86 },
  { name: 'Medine', country: 'Suudi Arabistan', lat: 24.47, lon: 39.61 },
  { name: 'Dubai', country: 'Birleşik Arap Emirlikleri', lat: 25.2, lon: 55.27 },
  { name: 'İskenderiye', country: 'Mısır', lat: 31.2, lon: 29.92 },
  { name: 'Kazablanka', country: 'Fas', lat: 33.57, lon: -7.59 },
  { name: 'Mumbai', country: 'Hindistan', lat: 19.08, lon: 72.88 },
  { name: 'Karaçi', country: 'Pakistan', lat: 24.86, lon: 67.0 },
  { name: 'Şanghay', country: 'Çin', lat: 31.23, lon: 121.47 },
  { name: 'Hong Kong', country: 'Çin', lat: 22.32, lon: 114.17 },
  { name: 'Osaka', country: 'Japonya', lat: 34.69, lon: 135.5 },
  { name: 'Sidney', country: 'Avustralya', lat: -33.87, lon: 151.21 },
  { name: 'Melbourne', country: 'Avustralya', lat: -37.81, lon: 144.96 },
  { name: 'Almatı', country: 'Kazakistan', lat: 43.24, lon: 76.89 },
  { name: 'Semerkant', country: 'Özbekistan', lat: 39.65, lon: 66.96 },
  { name: 'Davos', country: 'İsviçre', lat: 46.8, lon: 9.84 },
  { name: 'Brüksel', country: 'Belçika', lat: 50.85, lon: 4.35 },
]

/** Kriz bölgeleri (Kriz Masası) — ülke adından önce bakılır. */
const REGIONS = [
  'Kızıldeniz', 'Gazze', 'Batı Şeria', 'Karadeniz', 'Doğu Akdeniz', 'Akdeniz', 'Ege', 'Basra Körfezi', 'Hürmüz Boğazı', 'Tayvan Boğazı',
  'Güney Çin Denizi', 'Donbas', 'Kırım', 'Dağlık Karabağ', 'Kafkasya', 'Sahel', 'Darfur', 'Keşmir', 'Orta Doğu', 'Balkanlar', 'Baltık', 'Kore Yarımadası',
]

const ISTANBUL = { lat: 41.01, lon: 28.98 }
const TR_TZ = 'Europe/Istanbul'

export type DunyaPlace = { country: string; upper: string; short: string; city: string | null; capital: string; tz: string; lat: number; lon: number }

export type DunyaFacts = {
  place: DunyaPlace | null
  /** «İstanbul – Tahran 2.050 km» için: hedef şehir adı ve km (10'a yuvarlı) */
  distance: { to: string; km: number } | null
  localTime: string | null
  trTime: string
  sides: [string, string] | null
  meetKind: 'ZİRVE' | 'ANLAŞMA' | 'GÖRÜŞME' | 'DİPLOMASİ'
  meetPlace: string | null
  dateLabel: string | null
  points: string[]
  turkeyImpact: string | null
  region: string | null
  tension: 1 | 2 | 3 | 4 | 5
}

const up = (s: string) => s.toLocaleUpperCase('tr-TR')
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** özel ad olarak geçiyor mu: önünde harf yok, ardından boşluk / noktalama / kesme / satır sonu */
const nameRe = (n: string) => new RegExp(`(?<![\\p{L}])${esc(n)}(?=['’\\s.,;:!?)"”-]|$)`, 'u')

function firstIndex(t: string, names: string[]): number {
  let best = -1
  for (const n of names) {
    const m = nameRe(n).exec(t)
    if (m && (best < 0 || m.index < best)) best = m.index
  }
  return best
}

/** Metinde geçen ülkeler, ilk geçiş sırasına göre. */
export function countriesIn(t: string): Country[] {
  return COUNTRIES.map((c) => ({ c, i: firstIndex(t, [c.name, ...(c.aliases ?? [])]) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.c)
}

export function cityIn(t: string): (typeof CITIES)[number] | { name: string; country: string; lat: number; lon: number } | null {
  const all = [...CITIES, ...COUNTRIES.filter((c) => c.name !== 'Türkiye').map((c) => ({ name: c.capital, country: c.name, lat: c.lat, lon: c.lon }))]
  let best: { c: (typeof all)[number]; i: number } | null = null
  for (const c of all) {
    const m = nameRe(c.name).exec(t)
    if (m && (!best || m.index < best.i)) best = { c, i: m.index }
  }
  return best?.c ?? null
}

export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const r = Math.PI / 180
  const dLat = (b.lat - a.lat) * r
  const dLon = (b.lon - a.lon) * r
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

export const formatKm = (km: number) => `${Math.round(km / 10) * 10}`.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

export function clockIn(tz: string, now: Date): string {
  return new Intl.DateTimeFormat('tr-TR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(now).replace(':', '.')
}

/** Dünya haberindeki yer: önce metindeki şehir, yoksa Türkiye dışındaki ilk ülke. */
export function placeOf(t: string): DunyaPlace | null {
  const city = cityIn(t)
  const countries = countriesIn(t).filter((c) => c.name !== 'Türkiye')
  const c = city ? COUNTRIES.find((x) => x.name === city.country) ?? null : countries[0] ?? null
  if (!c) return null
  return {
    country: c.name,
    upper: up(c.name),
    short: c.short ?? up(c.name),
    city: city ? city.name : null,
    capital: c.capital,
    tz: c.tz,
    lat: city ? city.lat : c.lat,
    lon: city ? city.lon : c.lon,
  }
}

const sentences = (t: string) =>
  maskInnerDots(t.replace(/\s+/g, ' '))
    .split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9“"'])/u)
    .map((s) => unmaskDots(s).trim())
    .filter((s) => s.length > 8)

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N} ]/gu, '').trim()

/** Neler Biliyoruz: metinden en fazla üç kısa cümle (başlığın tekrarı değil). */
export function keyPoints(body: string, headline: string, max = 3, maxLen = 64): string[] {
  const h = norm(headline)
  const out: string[] = []
  for (const s of sentences(body)) {
    const n = norm(s)
    if (!n || n === h || h.includes(n) || n.includes(h)) continue
    let p = s.replace(/[.!]+$/u, '')
    if (p.length > maxLen) {
      const cut = p.slice(0, maxLen)
      const sp = cut.lastIndexOf(' ')
      p = `${cut.slice(0, sp > maxLen * 0.6 ? sp : maxLen).replace(/[,;:]$/u, '')}…`
    }
    out.push(p)
    if (out.length >= max) break
  }
  return out
}

const TR_RE = /(?<![\p{L}])(Türkiye|Türk(?:iye)?['’]?\p{L}*\s|Ankara|ülkemiz\p{L}*|akaryakıt|Türk lirası|dolar\/TL|ihracatçı|Türk vatandaş\p{L}*)/u

/** Türkiye'ye Etkisi: Türkiye'yi anan ilk cümle (başlık değil). */
export function turkeyImpactOf(body: string, headline: string): string | null {
  const h = norm(headline)
  for (const s of sentences(body)) {
    if (norm(s) === h) continue
    if (TR_RE.test(s)) return s.replace(/\s+$/u, '')
  }
  return null
}

export function regionOf(t: string): string | null {
  let best: { r: string; i: number } | null = null
  for (const r of REGIONS) {
    const m = nameRe(r).exec(t)
    if (m && (!best || m.index < best.i)) best = { r, i: m.index }
  }
  return best?.r ?? null
}

/** Metindeki kelimelere göre gerilim seviyesi; ateşkes / anlaşma bir basamak düşürür. */
export function tensionOf(t: string): 1 | 2 | 3 | 4 | 5 {
  const l = t.toLocaleLowerCase('tr-TR')
  let v = /savaş|bombardıman|hava saldırı|füze|roket|işgal/u.test(l)
    ? 5
    : /saldırı|çatışma|patlama|hayatını kaybetti|öldü|yaralandı|vuruldu/u.test(l)
      ? 4
      : /gerilim|tehdit|tatbikat|alarm|uyarı|yaptırım|kriz/u.test(l)
        ? 3
        : /görüşme|müzakere|diplomasi/u.test(l)
          ? 2
          : 3
  if (/ateşkes|barış anlaşması|uzlaş/u.test(l)) v = Math.max(1, v - 1)
  return v as 1 | 2 | 3 | 4 | 5
}

export const TENSION_LABEL = ['', 'DÜŞÜK', 'SINIRLI', 'ORTA', 'YÜKSEK', 'ÇOK YÜKSEK'] as const

export function meetKindOf(t: string): DunyaFacts['meetKind'] {
  const l = t.toLocaleLowerCase('tr-TR')
  if (/zirve/u.test(l)) return 'ZİRVE'
  if (/anlaşma|mutabakat|imzala/u.test(l)) return 'ANLAŞMA'
  if (/görüş(?:me|tü|tüler)|bir araya geldi|ziyaret/u.test(l)) return 'GÖRÜŞME'
  return 'DİPLOMASİ'
}

export function dunyaFacts(input: { headline: string; body: string; now?: Date }): DunyaFacts {
  const now = input.now ?? new Date()
  const all = `${input.headline}. ${input.body}`
  const place = placeOf(all)
  const cs = countriesIn(all)
  const city = cityIn(all)
  const d = dateOf(all)
  const target = place ? { name: place.city ?? place.capital, lat: place.lat, lon: place.lon } : null
  return {
    place,
    distance: target ? { to: target.name, km: Math.round(distanceKm(ISTANBUL, target) / 10) * 10 } : null,
    localTime: place ? clockIn(place.tz, now) : null,
    trTime: clockIn(TR_TZ, now),
    sides: cs.length >= 2 ? [cs[0]!.short ?? up(cs[0]!.name), cs[1]!.short ?? up(cs[1]!.name)] : null,
    meetKind: meetKindOf(all),
    meetPlace: city ? city.name : null,
    dateLabel: d ? `${d.day} ${d.month}` : null,
    points: keyPoints(input.body, input.headline),
    turkeyImpact: turkeyImpactOf(input.body, input.headline),
    region: regionOf(all) ?? place?.country ?? null,
    tension: tensionOf(all),
  }
}
