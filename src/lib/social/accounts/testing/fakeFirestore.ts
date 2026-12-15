/**
 * Test-only in-memory Firestore (Admin SDK subset). Transactions are
 * serialized through a mutex, modelling Firestore's isolation for the
 * single-use / no-duplicate tests. Never used outside tests.
 */
type Data = Record<string, unknown>

class AlreadyExists extends Error {
  code = 6
  constructor(path: string) {
    super(`6 ALREADY_EXISTS: ${path}`)
  }
}
class NotFound extends Error {
  code = 5
  constructor(path: string) {
    super(`5 NOT_FOUND: ${path}`)
  }
}

export class FakeFirestore {
  readonly store = new Map<string, Data>()
  writes = 0
  /** Query executions (cost checks: no full-collection scans). */
  reads = 0
  private lock: Promise<unknown> = Promise.resolve()
  private autoId = 0

  collection(name: string) {
    return new FakeCollection(this, name)
  }

  async runTransaction<T>(fn: (tx: FakeTransaction) => Promise<T>): Promise<T> {
    const run = this.lock.then(async () => {
      const tx = new FakeTransaction(this)
      const result = await fn(tx)
      tx.commit()
      return result
    })
    this.lock = run.catch(() => undefined)
    return run
  }

  async getAll(...refs: FakeDocRef[]) {
    return Promise.all(refs.map((r) => r.get()))
  }

  nextId(): string {
    this.autoId += 1
    return `auto-${this.autoId}`
  }

  docs(collection: string): Array<{ id: string; data: Data }> {
    const prefix = `${collection}/`
    return [...this.store.entries()]
      .filter(([k]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('/'))
      .map(([k, data]) => ({ id: k.slice(prefix.length), data }))
  }
}

class FakeCollection {
  constructor(private db: FakeFirestore, readonly name: string) {}
  doc(id?: string) {
    const docId = id ?? this.db.nextId()
    return new FakeDocRef(this.db, `${this.name}/${docId}`, docId)
  }
  async add(data: Data) {
    const ref = this.doc(this.db.nextId())
    await ref.set(data)
    return ref
  }
  select() {
    return this
  }
  where(field: string, op: FilterOp, value: unknown) {
    return new FakeQuery(this.db, this.name, [[field, op, value]], null)
  }
  orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
    return new FakeQuery(this.db, this.name, [], null, [field, dir])
  }
  limit(n: number) {
    return new FakeQuery(this.db, this.name, [], n)
  }
  async get() {
    return {
      docs: this.db.docs(this.name).map((d) => ({ id: d.id, data: () => structuredClone(d.data) })),
    }
  }
}

type FilterOp = '==' | '<' | '<=' | '>' | '>=' | 'in' | 'array-contains'

function cmp(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b))
}

/** Dotted field paths (`ownership.ownerUid`) like the real SDK. */
function fieldOf(data: Data, path: string): unknown {
  let cur: unknown = data
  for (const k of path.split('.')) {
    if (!cur || typeof cur !== 'object') return undefined
    cur = (cur as Data)[k]
  }
  return cur
}

function passes(v: unknown, op: FilterOp, want: unknown): boolean {
  switch (op) {
    case '==':
      return v === want
    case 'in':
      return Array.isArray(want) && want.includes(v)
    case 'array-contains':
      return Array.isArray(v) && v.includes(want)
    default:
      // Firestore range filters only match values of the same type.
      if (typeof v !== typeof want || v === null || v === undefined) return false
      if (op === '<') return cmp(v, want) < 0
      if (op === '<=') return cmp(v, want) <= 0
      if (op === '>') return cmp(v, want) > 0
      return cmp(v, want) >= 0
  }
}

/** Query subset: where (==, ranges, in, array-contains), orderBy, limit, select. */
class FakeQuery {
  constructor(
    private db: FakeFirestore,
    private name: string,
    private filters: Array<[string, FilterOp, unknown]>,
    private max: number | null,
    private order: [string, 'asc' | 'desc'] | null = null,
    /** Second ordering field (tie-break) and a multi-value cursor. */
    private order2: [string, 'asc' | 'desc'] | null = null,
    private cursor: unknown[] | null = null,
  ) {}
  where(field: string, op: FilterOp, value: unknown) {
    return new FakeQuery(this.db, this.name, [...this.filters, [field, op, value]], this.max, this.order, this.order2, this.cursor)
  }
  orderBy(field: string, dir: 'asc' | 'desc' = 'asc') {
    if (this.order) return new FakeQuery(this.db, this.name, this.filters, this.max, this.order, [field, dir], this.cursor)
    return new FakeQuery(this.db, this.name, this.filters, this.max, [field, dir])
  }
  count() {
    return {
      get: async () => {
        const n = (await this.get()).size
        return { data: () => ({ count: n }) }
      },
    }
  }
  limit(n: number) {
    return new FakeQuery(this.db, this.name, this.filters, n, this.order, this.order2, this.cursor)
  }
  /** Cursor on the ordering field (exclusive), like the real SDK's startAfter(value). */
  startAfter(...values: unknown[]) {
    if (!this.order) throw new Error('startAfter needs orderBy')
    return new FakeQuery(this.db, this.name, this.filters, this.max, this.order, this.order2, values)
  }
  select() {
    return this
  }
  async get() {
    this.db.reads += 1
    let docs = this.db.docs(this.name).filter((d) => this.filters.every(([f, op, v]) => passes(fieldOf(d.data, f), op, v)))
    if (this.order) {
      const keys = [this.order, this.order2].filter((o): o is [string, 'asc' | 'desc'] => !!o)
      const val = (d: { id: string; data: Data }, f: string) => (f === '__name__' ? d.id : fieldOf(d.data, f))
      docs = docs.filter((d) => keys.every(([f]) => val(d, f) !== undefined))
      const compare = (get: (i: number) => [unknown, unknown]) => {
        for (let i = 0; i < keys.length; i++) {
          const c = (keys[i]![1] === 'asc' ? 1 : -1) * cmp(...get(i))
          if (c !== 0) return c
        }
        return 0
      }
      docs.sort((a, b) => compare((i) => [val(a, keys[i]![0]), val(b, keys[i]![0])]))
      const cur = this.cursor
      if (cur) {
        docs = docs.filter((d) => {
          for (let i = 0; i < Math.min(cur.length, keys.length); i++) {
            const c = (keys[i]![1] === 'asc' ? 1 : -1) * cmp(val(d, keys[i]![0]), cur[i])
            if (c !== 0) return c > 0
          }
          return false
        })
      }
    }
    if (this.max !== null) docs = docs.slice(0, this.max)
    return { docs: docs.map((d) => ({ id: d.id, data: () => structuredClone(d.data) })), size: docs.length, empty: docs.length === 0 }
  }
}

export class FakeDocRef {
  constructor(private db: FakeFirestore, readonly path: string, readonly id: string) {}
  async get() {
    const data = this.db.store.get(this.path)
    return { exists: data !== undefined, id: this.id, data: () => (data ? structuredClone(data) : undefined) }
  }
  async set(data: Data, opts?: { merge?: boolean }) {
    const prev = this.db.store.get(this.path)
    this.db.store.set(this.path, opts?.merge && prev ? { ...prev, ...structuredClone(data) } : structuredClone(data))
    this.db.writes += 1
  }
  async create(data: Data) {
    if (this.db.store.has(this.path)) throw new AlreadyExists(this.path)
    this.db.store.set(this.path, structuredClone(data))
    this.db.writes += 1
  }
  async update(data: Data) {
    const prev = this.db.store.get(this.path)
    if (!prev) throw new NotFound(this.path)
    this.db.store.set(this.path, { ...prev, ...structuredClone(data) })
    this.db.writes += 1
  }
  async delete() {
    this.db.store.delete(this.path)
    this.db.writes += 1
  }
}

class FakeTransaction {
  private ops: Array<() => void> = []
  constructor(private db: FakeFirestore) {}
  async get(ref: FakeDocRef) {
    return ref.get()
  }
  create(ref: FakeDocRef, data: Data) {
    this.ops.push(() => {
      if (this.db.store.has(ref.path)) throw new AlreadyExists(ref.path)
      this.db.store.set(ref.path, structuredClone(data))
      this.db.writes += 1
    })
    return this
  }
  update(ref: FakeDocRef, data: Data) {
    this.ops.push(() => {
      const prev = this.db.store.get(ref.path)
      if (!prev) throw new NotFound(ref.path)
      this.db.store.set(ref.path, { ...prev, ...structuredClone(data) })
      this.db.writes += 1
    })
    return this
  }
  set(ref: FakeDocRef, data: Data) {
    this.ops.push(() => {
      this.db.store.set(ref.path, structuredClone(data))
      this.db.writes += 1
    })
    return this
  }
  delete(ref: FakeDocRef) {
    this.ops.push(() => {
      this.db.store.delete(ref.path)
      this.db.writes += 1
    })
    return this
  }
  commit() {
    for (const op of this.ops) op()
  }
}
