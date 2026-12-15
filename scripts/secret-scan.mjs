/**
 * Gizli anahtar taraması. Bulunan değer ASLA yazdırılmaz (--redact=100).
 *   node scripts/secret-scan.mjs staged           commit öncesi
 *   node scripts/secret-scan.mjs tree             izlenen dosyaların tamamı
 *   node scripts/secret-scan.mjs range A..B       commit aralığı
 *   node scripts/secret-scan.mjs dir <klasör>     derleme çıktısı / imaj içeriği
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const [mode = 'staged', arg] = process.argv.slice(2)
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 1 << 28 })

/** Adıyla bile depoya girmemesi gereken dosyalar; içerik taraması bunları kaçırabilir. */
export const FORBIDDEN = /(^|\/)(?:\.env(?!\.example$|\.local\.example$|\.[\w.-]+\.example$)[\w.-]*|keystore\.properties|credentials\.json|\.netrc|id_(?:rsa|ed25519)|[^/]*(?:service-?account|-adminsdk-)[^/]*\.json|[^/]+\.(?:pem|key|p8|p12|pfx|jks|keystore|mobileprovision|certSigningRequest))$/i

function forbidden(files) {
  const bad = files.filter((f) => FORBIDDEN.test(f))
  for (const f of bad) console.error(`Anahtar dosyası depoya giremez: ${f}`)
  return bad.length
}
function gitleaks(...a) {
  const r = spawnSync('gitleaks', [...a, '--config', '.gitleaks.toml', '--redact=100', '--no-banner', '--verbose'], { encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.error) {
    console.error('gitleaks bulunamadı. Kurulum: brew install gitleaks')
    return 2
  }
  // Yalnız kural ve yer; bulunan satırın kendisi yazdırılmaz.
  for (const l of r.stdout.split('\n')) if (/^(RuleID|File|Line|Commit):/.test(l)) console.error(l)
  console.error(r.stderr.split('\n').filter((l) => /WRN|ERR|FTL|no leaks/.test(l)).join('\n'))
  return r.status
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  let bad = 0
  if (mode === 'staged') {
    bad += forbidden(git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z').split('\0').filter(Boolean))
    bad += gitleaks('git', '--staged')
  } else if (mode === 'range' && arg) {
    bad += forbidden(git('log', '--format=', '--name-only', '--diff-filter=ACMR', arg).split('\n').filter(Boolean))
    bad += gitleaks('git', `--log-opts=${arg}`)
  } else if (mode === 'tree') {
    const files = git('ls-files', '-z').split('\0').filter((f) => f && existsSync(f))
    bad += forbidden(files)
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'nh-scan-'))
    try {
      for (const f of files) cpSync(f, path.join(tmp, f), { recursive: true })
      cpSync('.gitleaks.toml', path.join(tmp, '.gitleaks.toml'))
      process.chdir(tmp)
      bad += gitleaks('dir', '.')
    } finally {
      process.chdir(os.tmpdir())
      rmSync(tmp, { recursive: true, force: true })
    }
  } else if (mode === 'dir' && arg) {
    bad += gitleaks('dir', arg)
  } else {
    console.error('Kullanım: staged | tree | range A..B | dir <klasör>')
    bad = 2
  }
  console.error(bad ? 'Gizli anahtar taraması: BULGU VAR' : 'Gizli anahtar taraması: temiz')
  process.exit(bad ? 1 : 0)
}
