/**
 * TASLAK KAYDEDİCİ (saf; React'siz) — Kurgu, Reklam ve Liste düzenleyicilerinin ortak otomatik kaydı.
 *
 * - Kaydedilmemiş alanlar, sunucu onaylayana kadar bırakılmaz; hata olursa artan aralıklarla yeniden denenir.
 * - Kayıtlar sıraya girer: aynı anda tek istek.
 * - Başka pencere araya girdiyse (409 edit_conflict) durur ve kullanıcının seçimini bekler.
 * - Yeni proje, ilk içerik gelene kadar sunucuda açılmaz (`create`).
 */
import { EDIT_CONFLICT, newEditSession, type EditRev } from './editRev'

export type Fields = Record<string, unknown>
export type SaveResult<T> = { ok: true; rev: number; data: T } | { ok: false; status: number; code?: string; error: string; rev?: number }
export type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict'
export type SaverState = { status: SaveStatus; error: string | null; created: boolean }

export interface SaverOptions<T> {
  /** sunucuya gitmemiş alanlar; yoksa null */
  peek: () => Fields | null
  /** gönderilen alanlar sunucuda; bu arada değişenler bekleyende kalmalı */
  saved: (sent: Fields, data: T) => void
  send: (body: Fields) => Promise<SaveResult<T>>
  /** yeni taslak: ilk kayıttan önce bir kez */
  create?: () => Promise<SaveResult<T>>
  delayMs?: number
}

export const RETRY_MS = [3_000, 8_000, 20_000, 60_000]
const retryable = (status: number) => status === 0 || status === 401 || status === 408 || status === 429 || status >= 500

export class DraftSaver<T> {
  state: SaverState
  readonly session = newEditSession()
  private rev = 0
  private seq = 0
  private tries = 0
  private conflictRev = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private inflight: Promise<boolean> | null = null
  private closed = false
  private discarded = false
  private listeners = new Set<() => void>()

  constructor(private o: SaverOptions<T>) {
    this.state = { status: 'saved', error: null, created: !o.create }
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  snapshot = () => this.state
  private set(p: Partial<SaverState>) {
    this.state = { ...this.state, ...p }
    this.listeners.forEach((f) => f())
  }
  private clear() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }
  private schedule(ms: number) {
    this.clear()
    if (!this.discarded) this.timer = setTimeout(() => void this.flush(), ms)
  }

  /** Sunucudan (yeniden) yüklenen projenin sürümü; bekleyen iş kalmadı. */
  reset(rev: number) {
    this.clear()
    this.rev = rev
    this.tries = 0
    this.set({ status: 'saved', error: null, created: true })
  }
  /** Sunucu işlemiyle (medya, ses) giden damga. */
  stamp = (): Fields => ({ baseRev: this.rev, editSession: this.session, editSeq: 0 })
  /** Sunucu işleminin döndürdüğü sürüm: yalnız bu pencereninse benimsenir, yoksa sonraki kayıt çakışmayı görür. */
  seen(edit: EditRev | undefined) {
    if (edit?.by === this.session) this.rev = Math.max(this.rev, edit.rev)
  }
  hasUnsaved = () => !this.discarded && (this.inflight !== null || this.o.peek() !== null)

  /** Kullanıcı bir şey değiştirdi. */
  touch() {
    if (this.state.status === 'conflict') return
    if (!this.inflight) {
      if (!this.o.peek()) {
        this.clear()
        this.set({ status: 'saved', error: null })
        return
      }
      if (this.state.status !== 'error') this.set({ status: 'dirty' })
    }
    const delay = this.o.delayMs ?? 700
    // yeni taslak: sekme kapanırsa son gövde ancak proje sunucuda varsa yollanabilir; ilk içerikte hemen açılır
    this.schedule(this.state.created ? delay : Math.min(delay, 100))
  }

  /** Bekleyen her şeyi şimdi kaydeder. Yeni ve boş taslak için kayıt AÇMAZ. */
  async flush(): Promise<boolean> {
    this.clear()
    while (this.inflight) await this.inflight
    if (this.discarded) return false
    if (this.state.status === 'conflict') return false
    if (!this.o.peek()) return true
    return this.start(false)
  }
  /** Sunucu işleminden önce: kaydet, proje sunucuda yoksa aç. */
  async ensure(): Promise<boolean> {
    if (!(await this.flush())) return false
    return this.state.created || this.start(true)
  }
  private start(openEmpty: boolean): Promise<boolean> {
    if (this.inflight) return this.inflight
    this.inflight = this.run(openEmpty).finally(() => {
      this.inflight = null
    })
    return this.inflight
  }

  private async run(openEmpty: boolean): Promise<boolean> {
    this.set({ status: 'saving' })
    if (!this.state.created && this.o.create) {
      const c = await this.safe(this.o.create())
      if (!c.ok) return this.failed(c)
      this.rev = c.rev
      this.set({ created: true })
    } else if (openEmpty) return true
    for (let body = this.o.peek(); body; body = this.o.peek()) {
      const r = await this.safe(this.o.send(this.guarded(body)))
      if (!r.ok) return this.failed(r)
      this.rev = Math.max(this.rev, r.rev)
      this.o.saved(body, r.data)
    }
    this.tries = 0
    this.set({ status: 'saved', error: null })
    return true
  }
  private safe = (p: Promise<SaveResult<T>>): Promise<SaveResult<T>> => p.catch(() => ({ ok: false as const, status: 0, error: 'Ağ hatası — istek sunucuya ulaşmadı' }))
  private guarded = (body: Fields): Fields => ({ ...body, baseRev: this.rev, editSession: this.session, editSeq: ++this.seq })

  private failed(r: { status: number; code?: string; error: string; rev?: number }): false {
    if (r.code === EDIT_CONFLICT) {
      this.conflictRev = r.rev ?? this.rev
      this.set({ status: 'conflict', error: r.error })
      return false
    }
    this.set({ status: 'error', error: r.error })
    if (retryable(r.status) && !(this.closed && this.tries >= RETRY_MS.length)) this.schedule(RETRY_MS[Math.min(this.tries++, RETRY_MS.length - 1)]!)
    return false
  }

  /** Çakışmada: buradaki değişiklikleri güncel sürümün üzerine yazar (değişmeyen alanlar öbür pencereden kalır). */
  keepMine(): Promise<boolean> {
    this.rev = this.conflictRev
    this.set({ status: 'dirty', error: null })
    return this.flush()
  }
  /** Sayfa kapanırken gönderilecek son gövde (uçuştaki istek iptal olabileceği için onun alanları da içindedir). */
  closingBody(): Fields | null {
    if (this.discarded || !this.state.created || this.state.status === 'conflict') return null
    const b = this.o.peek()
    return b ? this.guarded(b) : null
  }
  open() {
    this.closed = false
  }
  /** Düzenleyici kapandı: bekleyeni gönderir, hata olursa birkaç kez daha dener. `discard`: hiç göndermez. */
  close(discard = false) {
    this.closed = true
    this.discarded ||= discard
    this.clear()
    if (!this.discarded) void this.flush()
  }
}
