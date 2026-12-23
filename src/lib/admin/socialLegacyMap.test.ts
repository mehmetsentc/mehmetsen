import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { LEGACY_SOCIAL_SCREENS, legacySocialRedirect } from './socialLegacyMap'
import { parseRoute } from '@/components/admin/sosyal/nav'

const on = { socialV3: true }
const ROOT = join(process.cwd(), 'src/app/admin/social')

function pages(dir: string, base = '/admin/social'): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...pages(full, `${base}/${name}`))
    else if (name === 'page.tsx') out.push(base)
  }
  return out
}

describe('eski sosyal ekran eşlemesi', () => {
  it('tablodaki 23 ekran, depodaki eski sayfalarla birebir aynıdır (eksik / fazla yok)', () => {
    expect(LEGACY_SOCIAL_SCREENS).toHaveLength(23)
    expect(LEGACY_SOCIAL_SCREENS.map((r) => r.path).sort()).toEqual(pages(ROOT).sort())
  })
  it('hiçbir eski sayfa silinmedi', () => {
    for (const r of LEGACY_SOCIAL_SCREENS) expect(existsSync(join(process.cwd(), 'src/app', r.path, 'page.tsx')), r.path).toBe(true)
  })
  it('yalnız «tam» karşılığı olan ekran yönlendirilir; eksiği olan ekranın eksiği yazılıdır', () => {
    for (const r of LEGACY_SOCIAL_SCREENS) {
      expect(r.redirect, r.path).toBe(r.verdict === 'tam')
      if (r.verdict !== 'tam') expect(r.missing.length, r.path).toBeGreaterThan(10)
    }
    expect(LEGACY_SOCIAL_SCREENS.filter((r) => r.redirect).map((r) => r.path)).toEqual([
      '/admin/social/agent', '/admin/social/analytics', '/admin/social/automation', '/admin/social/calendar', '/admin/social/comments', '/admin/social/health', '/admin/social/history',
      '/admin/social/inbox', '/admin/social/network', '/admin/social/places', '/admin/social/settings', '/admin/social/team', '/admin/social/workspace',
    ])
  })
  it('yönlendirme hedefleri yeni stüdyoda gerçek ekranlardır', () => {
    for (const r of LEGACY_SOCIAL_SCREENS.filter((x) => x.redirect)) {
      const to = legacySocialRedirect(r.path, '', on)!
      expect(to.startsWith('/admin/sosyal/'), r.path).toBe(true)
      const seg = to.split('?')[0]!.slice('/admin/sosyal/'.length).split('/')
      expect(parseRoute(seg).screen, `${r.path} → ${to}`).not.toBe('not_found')
    }
  })
})

describe('bölüm olarak taşınan eski ekranlar', () => {
  const router = readFileSync(join(process.cwd(), 'src/components/admin/sosyal/StudioRouter.tsx'), 'utf8')
  it('yönlendirilen her eski ekranın paneli yeni ekranda gerçekten çiziliyor', () => {
    for (const c of ['<AgentPanel />', '<SocialReportPanel />', '<AccountReports />', '<SocialCommentsModeration />', '<SocialInboxPanel initialTab="settings" />', '<ProvinceNetworkPanel />', '<SocialPlacesPanel />', '<SocialHealthDetail />'])
      expect(router, c).toContain(c)
  })
  it('hedefteki bölüm adı yeni ekranın tanıdığı bir bölümdür', () => {
    for (const r of LEGACY_SOCIAL_SCREENS.filter((x) => x.redirect && x.target!.includes('bolum='))) {
      const bolum = new URLSearchParams(r.target!.split('?')[1]).get('bolum')!
      if (bolum === 'calisma-alanlari') continue // Management.TeamView
      expect(router, `${r.path} → ${bolum}`).toContain(`'${bolum}'`)
    }
  })
  it('il seçimi ve hesap (account / accountId) kaybolmaz', () => {
    expect(legacySocialRedirect('/admin/social/network', 'city=canakkale', on)).toBe('/admin/sosyal/ag?bolum=harita&city=canakkale')
    expect(legacySocialRedirect('/admin/social/comments', 'accountId=facebook_42', on)).toBe('/admin/sosyal/yorumlar?hesap=facebook_42')
    expect(legacySocialRedirect('/admin/social/inbox', 'account=instagram_1', on)).toBe('/admin/sosyal/gelen-kutusu?hesap=instagram_1')
  })
})

describe('legacySocialRedirect', () => {
  it('bayrak kapalıyken hiçbir şey yönlendirilmez', () => {
    for (const r of LEGACY_SOCIAL_SCREENS) expect(legacySocialRedirect(r.path, '', { socialV3: false })).toBeNull()
  })
  it('?eski=1 eski ekranı açık tutar', () => {
    expect(legacySocialRedirect('/admin/social/automation', 'eski=1', on)).toBeNull()
    expect(legacySocialRedirect('/admin/social/history', 'account=instagram_1&eski=1', on)).toBeNull()
  })
  it('hesap parametresi kaybolmaz: otomasyon hesabın sekmesine, geçmiş hesap süzgecine gider', () => {
    expect(legacySocialRedirect('/admin/social/automation', 'account=instagram_9100000000000012', on)).toBe('/admin/sosyal/hesap/instagram_9100000000000012/otomasyon')
    expect(legacySocialRedirect('/admin/social/history', 'account=facebook_42', on)).toBe('/admin/sosyal/paylasimlar?hesap=facebook_42')
    expect(legacySocialRedirect('/admin/social/automation', '', on)).toBe('/admin/sosyal/otomasyonlar')
  })
  it('geçersiz hesap kimliği adrese taşınmaz', () => {
    expect(legacySocialRedirect('/admin/social/history', 'account=../../x', on)).toBe('/admin/sosyal/paylasimlar')
  })
  it('çalışma alanları doğru bölüme iner; diğer parametreler taşınır', () => {
    expect(legacySocialRedirect('/admin/social/workspace', '', on)).toBe('/admin/sosyal/ekip?bolum=calisma-alanlari')
    expect(legacySocialRedirect('/admin/social/calendar/', 'gorunum=ay', on)).toBe('/admin/sosyal/takvim?gorunum=ay')
  })
  it('OAuth dönüşü ve davet adresleri ASLA yönlendirilmez (parametre / belirteç kaybı olmaz)', () => {
    expect(legacySocialRedirect('/admin/social', 'fbApp=ok&pageId=1&siteId=x', on)).toBeNull()
    expect(legacySocialRedirect('/admin/social/accounts', 'social=connected&account=instagram_1&owner=central', on)).toBeNull()
    expect(legacySocialRedirect('/admin/social/workspace/accept', '', on)).toBeNull()
    expect(legacySocialRedirect('/admin/social/shares', 'account=instagram_1', on)).toBeNull()
    expect(legacySocialRedirect('/admin/social/uncertain', '', on)).toBeNull()
  })
  it('tabloda olmayan adres yönlendirilmez', () => {
    expect(legacySocialRedirect('/admin/social/yok', '', on)).toBeNull()
    expect(legacySocialRedirect('/admin/sosyal/takvim', '', on)).toBeNull()
  })
})
