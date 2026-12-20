/**
 * Yerel Postgres'i Neon HTTP gibi gösteren test vekili (yeni bağımlılık yok).
 * Gerçek drizzle + neon-http sürücüsü çalışır; yalnız ağ ucu yerele yönlenir. Üretimde kullanılmaz.
 */
import net from 'node:net'

const cstr = (s) => Buffer.concat([Buffer.from(s, 'utf8'), Buffer.from([0])])
const i32 = (n) => { const b = Buffer.alloc(4); b.writeInt32BE(n); return b }
const i16 = (n) => { const b = Buffer.alloc(2); b.writeInt16BE(n); return b }
const msg = (type, ...parts) => { const body = Buffer.concat(parts); return Buffer.concat([Buffer.from(type), i32(body.length + 4), body]) }

class Conn {
  constructor(port, database) {
    this.sock = net.connect(port, '127.0.0.1')
    this.sock.setNoDelay(true)
    this.buf = Buffer.alloc(0)
    this.queue = []
    this.sock.on('data', (d) => {
      this.buf = Buffer.concat([this.buf, d])
      while (this.buf.length >= 5) {
        const len = this.buf.readInt32BE(1) + 1
        if (this.buf.length < len) break
        this.handler?.(String.fromCharCode(this.buf[0]), this.buf.subarray(5, len))
        this.buf = this.buf.subarray(len)
      }
    })
    this.ready = this.until((res, rej) => {
      this.handler = (t, b) => { if (t === 'Z') res(); if (t === 'E') rej(parseError(b)) }
      const body = Buffer.concat([i32(196608), cstr('user'), cstr('postgres'), cstr('database'), cstr(database), Buffer.from([0])])
      this.sock.write(Buffer.concat([i32(body.length + 4), body]))
    })
  }
  until(start) {
    return new Promise((res, rej) => { this.sock.once('error', rej); start(res, rej) })
  }
  query(text, params = []) {
    return this.until((res, rej) => {
      const out = { fields: [], rows: [], rowCount: 0, command: '' }
      let err = null
      this.handler = (t, b) => {
        if (t === 'T') {
          let o = 2
          for (let i = 0, n = b.readInt16BE(0); i < n; i++) {
            const end = b.indexOf(0, o)
            out.fields.push({ name: b.toString('utf8', o, end), dataTypeID: b.readInt32BE(end + 7) })
            o = end + 19
          }
        } else if (t === 'D') {
          let o = 2
          const row = []
          for (let i = 0, n = b.readInt16BE(0); i < n; i++) {
            const len = b.readInt32BE(o); o += 4
            if (len < 0) row.push(null)
            else { row.push(b.toString('utf8', o, o + len)); o += len }
          }
          out.rows.push(row)
        } else if (t === 'C') {
          const tag = b.toString('utf8', 0, b.length - 1).split(' ')
          out.command = tag[0]; out.rowCount = Number(tag.at(-1)) || 0
        } else if (t === 'E') err = parseError(b)
        else if (t === 'Z') err ? rej(err) : res(out)
      }
      const vals = params.map((p) => (p === null || p === undefined ? i32(-1) : (() => { const v = Buffer.from(typeof p === 'string' ? p : typeof p === 'object' ? JSON.stringify(p) : String(p), 'utf8'); return Buffer.concat([i32(v.length), v]) })()))
      this.sock.write(Buffer.concat([
        msg('P', cstr(''), cstr(text), i16(0)), msg('B', cstr(''), cstr(''), i16(0), i16(vals.length), ...vals, i16(0)),
        msg('D', Buffer.from('P'), cstr('')), msg('E', cstr(''), i32(0)), msg('S'),
      ]))
    })
  }
  /** Çok ifadeli SQL dosyası (basit protokol). */
  script(text) {
    return this.until((res, rej) => {
      let err = null
      this.handler = (t, b) => { if (t === 'E') err ??= parseError(b); if (t === 'Z') err ? rej(err) : res() }
      this.sock.write(msg('Q', cstr(text)))
    })
  }
  end() { this.sock.end(msg('X')) }
}
function parseError(b) {
  const f = {}
  let o = 0
  while (b[o]) { const end = b.indexOf(0, o + 1); f[String.fromCharCode(b[o])] = b.toString('utf8', o + 1, end); o = end + 1 }
  return Object.assign(new Error(f.M), { code: f.C, detail: f.D, constraint: f.n })
}

// macOS dinleme kuyruğu kısa: aynı anda en çok 48 bağlantı açılır (gerçek eşzamanlılık korunur).
let open = 0
const waiting = []
const acquire = () => (open < 48 ? (open++, Promise.resolve()) : new Promise((r) => waiting.push(r)))
const release = () => { const next = waiting.shift(); next ? next() : open-- }

export async function runSql(port, database, queries) {
  await acquire()
  const c = new Conn(port, database)
  try {
    await c.ready
    if (queries.length === 1) return [await c.query(queries[0].query, queries[0].params)]
    await c.query('BEGIN')
    const out = []
    for (const q of queries) out.push(await c.query(q.query, q.params))
    await c.query('COMMIT')
    return out
  } finally {
    release()
    c.end()
  }
}

export async function runScript(port, database, text) {
  const c = new Conn(port, database)
  try { await c.ready; await c.script(text) } finally { c.end() }
}

export const FAKE_DATABASE_URL = 'postgresql://test:test@ep-local.neon-local.invalid/test'

/** globalThis.fetch'i sarar: yalnız sahte Neon adresi yerele gider. */
export function installNeonLocal(port, database) {
  const real = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    const href = typeof url === 'string' ? url : (url?.url ?? String(url))
    if (!href.includes('neon-local.invalid')) return real(url, init)
    const body = JSON.parse(init.body)
    const array = new Headers(init.headers).get('neon-array-mode') === 'true'
    const shape = (r) => ({ ...r, rowAsArray: array, rows: array ? r.rows : r.rows.map((x) => Object.fromEntries(r.fields.map((f, i) => [f.name, x[i]]))) })
    try {
      const res = await runSql(port, database, body.queries ?? [body])
      return Response.json(body.queries ? { results: res.map(shape) } : shape(res[0]))
    } catch (e) {
      return Response.json({ message: e.message, code: e.code, detail: e.detail, constraint: e.constraint }, { status: 400 })
    }
  }
  return () => { globalThis.fetch = real }
}
