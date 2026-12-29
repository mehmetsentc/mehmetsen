import { describe, expect, it } from 'vitest'
import { hasPermission, type CmsPermission, type CmsRole } from '@/types/cms'
import { activeScopedTab, activeTab, adminLocation, adminNavTree, primaryAction, scopedTabs, workspaceTabs, type AdminNavFlags, carryAccountContext } from './adminNav'
import { WORKSPACES, workspaceForPath } from './workspaces'

const ALL: AdminNavFlags = { socialV3: true, mediaStudio: true, studioShell: true, apiCenter: true, mercek: true }
const OFF: AdminNavFlags = { socialV3: false, mediaStudio: false, studioShell: false, apiCenter: false, mercek: false }
const admin = { can: () => true, isSuperAdmin: true }
const only = (...perms: CmsPermission[]) => ({ can: (p: CmsPermission) => perms.includes(p), isSuperAdmin: false })
const at = (path: string, search = '', flags = ALL) => adminLocation(path, search, flags, admin)

describe('adminNav: tek menü tanımı', () => {
  it('sol menü tam 8 çalışma alanıdır ve her alanın giriş adresi kendi alanındadır', () => {
    const tree = adminNavTree(ALL, admin)
    expect(tree.map((e) => e.workspace.id)).toEqual(WORKSPACES.map((w) => w.id))
    expect(tree).toHaveLength(8)
    for (const e of tree) expect(workspaceForPath(e.href.split('?')[0])?.id).toBe(e.workspace.id)
  })

  it('her sekme kendi çalışma alanının adresidir (bir ekranın tek sahibi vardır)', () => {
    for (const flags of [ALL, OFF]) {
      const seen = new Map<string, string>()
      for (const e of adminNavTree(flags, admin)) {
        for (const t of e.tabs) {
          expect(workspaceForPath(t.href.split('?')[0])?.id, t.href).toBe(e.workspace.id)
          expect(seen.get(t.href), `${t.href} iki alanda`).toBeUndefined()
          seen.set(t.href, e.workspace.id)
        }
      }
    }
  })

  it('Görev Merkezi adresi yalnız Operasyon Merkezi sekmesidir; stüdyonun «Üretimler» sekmesi kendi adresindedir', () => {
    const medya = workspaceTabs('medya', ALL, admin)
    expect(medya.some((t) => t.href.startsWith('/admin/gorev-merkezi'))).toBe(false)
    expect(medya.filter((t) => !t.more).map((t) => t.label)).toEqual(['Başlangıç', 'Projeler', 'Kütüphane', 'Şablonlar', 'Üretimler'])
    expect(at('/admin/video', 'sekme=uretimler').tab?.id).toBe('uretimler')
    expect(medya.some((t) => t.href.startsWith('/admin/planlananlar'))).toBe(false)
    expect(workspaceTabs('operasyon', ALL, admin).some((t) => t.href === '/admin/gorev-merkezi')).toBe(true)
    expect(at('/admin/gorev-merkezi').workspace?.id).toBe('operasyon')
    expect(at('/admin/gorev-merkezi').tab?.id).toBe('gorev')
  })

  it('API Merkezi tek yerdedir (Sistem) ve bayrak kapalıyken sekme çizilmez', () => {
    const on = adminNavTree(ALL, admin).flatMap((e) => e.tabs.filter((t) => t.href === '/admin/api-merkezi').map(() => e.workspace.id))
    expect(on).toEqual(['sistem'])
    expect(workspaceTabs('sistem', OFF, admin).some((t) => t.href === '/admin/api-merkezi')).toBe(false)
  })

  it('etkin sekme: sorgulu adres düz adresten, uzun önek kısa önekten önce gelir', () => {
    expect(at('/admin/news').tab?.id).toBe('haberler')
    expect(at('/admin/news', 'filter=draft').tab?.id).toBe('taslak')
    expect(at('/admin/news', 'filter=pending').tab?.id).toBe('onay')
    expect(at('/admin/news', 'filter=draft&q=deprem').tab?.id).toBe('taslak')
    expect(at('/admin/news/abc/edit').tab?.id).toBe('haberler')
    expect(at('/admin/approvals/xyz').tab?.id).toBe('onay')
    expect(at('/admin').tab?.id).toBe('genel')
    expect(at('/admin/canonical-drafts/rights').tab?.id).toBe('haklar')
    expect(at('/admin/crawler/raw-articles').tab?.id).toBe('crawler')
    expect(at('/admin/ai-instructions').tab?.id).toBe('talimat')
  })

  it('Sosyal Medya (V3): hesap ayrıntısı Hesaplarım sekmesindedir; eski ekranlar tek bağlantıda toplanır', () => {
    expect(at('/admin/sosyal').tab?.id).toBe('overview')
    expect(at('/admin/sosyal/hesap/acc_1/yorumlar').tab?.id).toBe('accounts')
    expect(at('/admin/sosyal/gelen-kutusu').tab?.id).toBe('inbox')
    expect(at('/admin/social/uncertain').tab?.id).toBe('eski')
    expect(at('/admin/social/uncertain').workspace?.id).toBe('sosyal')
    const tabs = workspaceTabs('sosyal', ALL, admin)
    expect(tabs.filter((t) => !t.more).map((t) => t.label)).toEqual(['Genel Bakış', 'Hesaplarım', 'Gelen Kutusu', 'Yorumlar', 'Paylaşımlar', 'İçerik Oluştur', 'Yayın Takvimi', 'Analizler'])
  })

  it('Sosyal Medya (V3 kapalı): eski bölümler sekme olur, yeni adresler listelenmez', () => {
    const tabs = workspaceTabs('sosyal', OFF, admin)
    expect(tabs.length).toBeGreaterThan(3)
    expect(tabs.some((t) => t.href.startsWith('/admin/sosyal'))).toBe(false)
    expect(at('/admin/social/uncertain', '', OFF).tab).not.toBeNull()
  })

  it('Medya Stüdyosu: kabuk açıkken stüdyo bölümleri, kapalıyken eski sekmeler', () => {
    expect(at('/admin/video').tab?.id).toBe('genel')
    expect(at('/admin/video', 'sekme=projeler').tab?.id).toBe('projeler')
    expect(at('/admin/kart-studyosu').tab?.id).toBe('sablonlar')
    expect(at('/admin/kart-studyosu', '', OFF).tab?.id).toBe('kart')
    expect(workspaceTabs('medya', OFF, admin).some((t) => t.href.startsWith('/admin/media-studio'))).toBe(false)
  })

  it('yetki: görülemeyen sekme çizilmez, sekmesi kalmayan alan menüden düşer', () => {
    const editor = only('news:read', 'news:create')
    const tree = adminNavTree(ALL, editor)
    expect(tree.map((e) => e.workspace.id)).toContain('haber')
    expect(tree.map((e) => e.workspace.id)).not.toContain('organizasyon')
    expect(workspaceTabs('sistem', ALL, editor).map((t) => t.id)).toEqual(['kategoriler'])
    // giriş sayfasını göremeyen kişi ilk görebildiği sekmeye gider
    expect(tree.find((e) => e.workspace.id === 'sistem')?.href).toBe('/admin/categories')
    // hiçbir izni olmayan panel kullanıcısı yalnız Genel Bakış'ı görür (eski menüdeki davranış)
    expect(adminNavTree(ALL, only()).map((e) => [e.workspace.id, e.tabs.map((t) => t.id)])).toEqual([['operasyon', ['genel']]])
  })

  it('gerçek roller: merkez yönetici isteyen ekranlar alt rollerin menüsünde yoktur', () => {
    const role = (r: CmsRole) => ({ can: (p: CmsPermission) => hasPermission(r, p), isSuperAdmin: r === 'super_admin' })
    // Medya Stüdyosu burada denetlenmez: izinleri studioNav.ts belirler.
    const ids = (r: CmsRole) => adminNavTree(ALL, role(r)).filter((e) => e.workspace.id !== 'medya').flatMap((e) => e.tabs.map((t) => `${e.workspace.id}/${t.id}`))
    // Sunucu bu ekranların verisini `system:settings`, `system:api_keys`, `roles:manage` ya da `users:assign_role` ile verir.
    const central = ['sosyal/inbox', 'sosyal/comments', 'sosyal/analytics', 'sosyal/automation', 'sosyal/health', 'organizasyon/yayincilar', 'organizasyon/ekip', 'organizasyon/roller', 'sistem/ayarlar', 'sistem/api', 'sistem/saglik']
    expect(ids('super_admin')).toEqual(expect.arrayContaining(central))
    for (const r of ['editor', 'author', 'video_editor'] as const) expect(ids(r).filter((id) => central.includes(id)), r).toEqual([])
    // Yazı işleri müdürü yayını yönetir; anahtar, rol ve ekip ataması yalnız süper yöneticidedir.
    expect(central.filter((id) => !ids('managing_editor').includes(id))).toEqual(['organizasyon/ekip', 'organizasyon/roller', 'sistem/api'])
    // Yazar ve video editörü sosyal medyayı ve MERCEK'i hiç görmez; haber listesine ulaşır.
    for (const r of ['author', 'video_editor'] as const) {
      expect(ids(r).some((id) => /^(sosyal|mercek)\//.test(id)), r).toBe(false)
      expect(ids(r), r).toContain('haber/haberler')
    }
    expect(ids('video_editor')).not.toContain('haber/hizli')
  })

  it('ana işlem bağlama göre tektir ve hedef ekranın kendisinde gizlenir', () => {
    const can = () => true
    expect(primaryAction('haber', '/admin/news', ALL, can)).toEqual({ label: 'Yeni haber', href: '/admin/news/create' })
    expect(primaryAction('haber', '/admin/news/create', ALL, can)).toBeNull()
    expect(primaryAction('haber', '/admin/news', ALL, () => false)).toBeNull()
    expect(primaryAction('medya', '/admin/video', ALL, can)).toEqual({ label: 'Yeni proje', create: 'studio' })
    expect(primaryAction('mercek', '/admin/mercek/arsiv', ALL, can)).toEqual({ label: 'Yeni dosya', href: '/admin/mercek' })
    expect(primaryAction('mercek', '/admin/mercek', ALL, can)).toBeNull()
    expect(primaryAction('sosyal', '/admin/sosyal', ALL, can)).toEqual({ label: 'İçerik oluştur', href: '/admin/sosyal/olustur' })
    expect(primaryAction('sosyal', '/admin/sosyal/olustur', ALL, can)).toBeNull()
    expect(primaryAction('sistem', '/admin/settings', ALL, can)).toBeNull()
    expect(primaryAction('kaynak', '/admin/crawler', ALL, can)).toBeNull()
  })

  it('hesap sayfasından «İçerik oluştur» hesap bağlamını taşır', () => {
    expect(primaryAction('sosyal', '/admin/sosyal/hesap/instagram_42/paylasimlar', ALL, () => true)).toEqual({ label: 'İçerik oluştur', href: '/admin/sosyal/olustur?hesap=instagram_42' })
    // Genel ekranda seçili hesap (?hesap=) da taşınır; biçimi bozuk kimlik adrese yazılmaz.
    expect(primaryAction('sosyal', '/admin/sosyal/yorumlar', ALL, () => true, 'hesap=facebook_7')).toEqual({ label: 'İçerik oluştur', href: '/admin/sosyal/olustur?hesap=facebook_7' })
    expect(primaryAction('sosyal', '/admin/sosyal/hesap/acc 1/paylasimlar', ALL, () => true)).toEqual({ label: 'İçerik oluştur', href: '/admin/sosyal/olustur' })
  })

  it('sekme bağlantıları seçili hesabı taşır: ekran değişince hesap yeniden seçilmez', () => {
    const at = (href: string, path: string, search = '') => carryAccountContext('sosyal', href, path, search, ALL)
    expect(at('/admin/sosyal/yorumlar', '/admin/sosyal/gelen-kutusu', 'hesap=instagram_42')).toBe('/admin/sosyal/yorumlar?hesap=instagram_42')
    expect(at('/admin/sosyal/takvim', '/admin/sosyal/hesap/instagram_42/mesajlar')).toBe('/admin/sosyal/takvim?hesap=instagram_42')
    for (const s of ['gelen-kutusu', 'paylasimlar', 'analiz', 'otomasyonlar', 'olustur']) expect(at(`/admin/sosyal/${s}`, '/admin/sosyal/yorumlar', 'hesap=threads_9')).toBe(`/admin/sosyal/${s}?hesap=threads_9`)
    // Hesapla ilgisi olmayan ekranlar ve başka alanlar değişmez.
    expect(at('/admin/sosyal/ekip', '/admin/sosyal/yorumlar', 'hesap=threads_9')).toBe('/admin/sosyal/ekip')
    expect(at('/admin/sosyal/yorumlar', '/admin/sosyal/gelen-kutusu')).toBe('/admin/sosyal/yorumlar')
    expect(carryAccountContext('haber', '/admin/news', '/admin/news', 'hesap=threads_9', ALL)).toBe('/admin/news')
    expect(carryAccountContext('sosyal', '/admin/sosyal/yorumlar', '/admin/sosyal/yorumlar', 'hesap=threads_9', { ...ALL, socialV3: false })).toBe('/admin/sosyal/yorumlar')
  })

  it('il / ilçe / kategori editörü yalnız kendi bölümünü görür', () => {
    const tabs = scopedTabs({ create: false, ads: false, manageStaff: false })
    expect(tabs.map((t) => t.label)).toEqual(['Haberlerim', 'Onay Bekleyenler', 'Taslaklar'])
    expect(scopedTabs({ create: true, ads: true, manageStaff: true }).map((t) => t.label)).toEqual(['Haberlerim', 'Onay Bekleyenler', 'Taslaklar', 'Yeni Haber', 'Reklamlarım', 'Ekibim'])
    expect(activeScopedTab(tabs, '/admin/news', 'filter=draft')?.id).toBe('taslak')
    expect(activeScopedTab(tabs, '/admin/news', '')?.id).toBe('haberlerim')
  })

  it('activeTab eşleşme yoksa null döner (yanlış sekme vurgulanmaz)', () => {
    expect(activeTab(workspaceTabs('haber', ALL, admin), 'haber', '/admin/bilinmeyen', '', ALL)).toBeNull()
  })

  it('stüdyo haritasında olmayan eski tekil sayfalar da bir sekmeye bağlanır', () => {
    const flags = { socialV3: true, mediaStudio: true, studioShell: true, apiCenter: true, mercek: true }
    const access = { can: () => true, isSuperAdmin: true }
    expect(adminLocation('/admin/kaydedilen-reels', '', flags, access).tab?.id).toBe('projeler')
    expect(adminLocation('/admin/ai/video', '', flags, access).tab?.id).toBe('ai')
  })
})
