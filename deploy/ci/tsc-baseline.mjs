/** Tip denetimi: bilinen eski hatalar dışında tek yeni hata bile başarısızdır. */
import { spawnSync } from 'node:child_process'
const KNOWN = ['src/lib/aiStudio/library.test.ts', 'src/lib/finops/', 'src/lib/seo/', 'factChecker.test.ts']
const r = spawnSync('npx', ['tsc', '-p', 'tsconfig.json', '--noEmit', '--incremental', 'false'], { encoding: 'utf8', maxBuffer: 1 << 26 })
const errors = (r.stdout + r.stderr).split('\n').filter((l) => l.includes('error TS'))
const fresh = errors.filter((l) => !(l.includes('.test.ts') && KNOWN.some((k) => l.includes(k))))
console.log(`toplam ${errors.length}, yeni ${fresh.length}`)
if (r.error || (r.status !== 0 && errors.length === 0)) { console.error(r.error ?? r.stderr); process.exit(1) }
if (fresh.length || errors.length > 7) { console.error([...fresh].join('\n')); process.exit(1) }
