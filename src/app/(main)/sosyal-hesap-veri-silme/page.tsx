import type { Metadata } from 'next'
import { NewspaperEditorialPage } from '@/components/home/desktop/NewspaperEditorialPage'
import { getSiteUrl } from '@/lib/seo'
import { CONFIRMATION_CODE_RE } from '@/lib/social/compliance/model'

export const dynamic = 'force-dynamic'

const siteUrl = getSiteUrl()

export const metadata: Metadata = {
  title: 'Sosyal Hesap Bağlantısı ve Veri Silme',
  description: 'NaHaber’e bağlanan Instagram, Facebook ve Threads hesaplarının bağlantısını kaldırma ve platform verilerinin silinmesi.',
  alternates: { canonical: `${siteUrl}/sosyal-hesap-veri-silme` },
  robots: { index: true, follow: true },
}

async function DeletionStatus({ code }: { code: string }) {
  if (!CONFIRMATION_CODE_RE.test(code)) {
    return <p role="status"><strong>Talep durumu:</strong> Onay kodu geçersiz.</p>
  }
  let found: Awaited<ReturnType<typeof import('@/lib/social/compliance/store').lookupByConfirmationCode>> = null
  try {
    const { lookupByConfirmationCode } = await import('@/lib/social/compliance/store')
    found = await lookupByConfirmationCode(code)
  } catch {
    return <p role="status"><strong>Talep durumu:</strong> Şu anda sorgulanamıyor; lütfen daha sonra tekrar deneyin.</p>
  }
  if (!found) return <p role="status"><strong>Talep durumu:</strong> Bu onay koduyla bir talep bulunamadı.</p>
  const fmt = (ms: number) => new Date(ms).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' })
  return (
    <div role="status" className="rounded border p-4">
      <p><strong>Talep durumu:</strong> {found.text}</p>
      {found.erasurePending ? <p>Veri silme talebi: kalan kayıtların silinmesi/anonimleştirilmesi henüz tamamlanmadı.</p> : null}
      <p>Talep alındı: {fmt(found.receivedAt)} · Son güncelleme: {fmt(found.updatedAt)}</p>
      <p>Onay kodu: <code>{code}</code></p>
    </div>
  )
}

export default async function SosyalHesapVeriSilmePage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const sp = await searchParams
  const code = typeof sp?.code === 'string' ? sp.code.trim().toUpperCase().slice(0, 40) : ''
  return (
    <NewspaperEditorialPage title="Sosyal hesap bağlantısı ve veri silme" kicker="Yasal" updated="Son güncelleme: Aralık 2026">
      <div className="space-y-6">
        {code ? <DeletionStatus code={code} /> : null}
        <h2>NaHaber hangi verileri saklar?</h2>
        <p>
          Instagram, Facebook (Sayfa) veya Threads hesabınızı NaHaber’e bağladığınızda giriş ve izin onayı
          platformun kendi ekranında yapılır; NaHaber şifrenizi görmez ve saklamaz. Bağlantı için şu bilgiler
          saklanır: platformdaki hesap/sayfa kimliği, görünen ad ve kullanıcı adı, verdiğiniz izinlerin listesi,
          erişim anahtarının geçerlilik süresi ve şifrelenmiş erişim anahtarı. Erişim anahtarı yalnız sunucuda
          şifreli tutulur, hiçbir ekranda gösterilmez.
        </p>
        <p>
          Bu bilgiler yalnız sizin seçtiğiniz haberleri, sizin onayınızla ya da sizin açtığınız otomatik paylaşım
          kurallarına göre bu hesapta yayımlamak ve bağlantının sağlığını kontrol etmek için kullanılır. Yapılan
          her paylaşım için haber, hesap, biçim, sonuç ve platformun verdiği gönderi kimliği kaydedilir; bu kayıt
          aynı haberin ikinci kez gönderilmesini önler.
        </p>

        <h2>Bağlantıyı NaHaber’den kaldırma</h2>
        <ol>
          <li>NaHaber’de oturum açın.</li>
          <li>
            Kişisel ve yayıncı hesapları için <a href="/settings/social" className="text-[rgb(var(--color-brand))] underline">Ayarlar → Sosyal hesaplarım</a>,
            kurumsal (merkez/il) hesaplar için yönetim panelinde <strong>Sosyal Medya → Hesaplar</strong> sayfasını açın.
          </li>
          <li>İlgili hesabın kartında <strong>«Bağlantıyı kaldır»</strong> düğmesine basın ve onaylayın.</li>
        </ol>
        <p>
          Bağlantı kaldırıldığında şifrelenmiş erişim anahtarı silinir; görünen ad, kullanıcı adı, izin listesi ve
          geçerlilik bilgisi temizlenir; bu hesaba bağlı otomatik paylaşım kuralları kapatılır ve bekleyen
          paylaşımlar iptal edilir. Daha önce yapılmış paylaşımların kaydı (haber, platform gönderi kimliği, tarih)
          ve denetim kayıtları, mükerrer yayını önlemek ve yasal yükümlülükler için saklanır.
        </p>

        <h2>Platform tarafında erişimi kaldırma</h2>
        <ul>
          <li>Instagram: Ayarlar → Uygulamalar ve web siteleri → NaHaber → Kaldır.</li>
          <li>Facebook: Ayarlar ve gizlilik → Ayarlar → İşletme entegrasyonları (veya Uygulamalar ve web siteleri) → NaHaber → Kaldır.</li>
          <li>Threads: Ayarlar → Hesap → Web sitesi izinleri → NaHaber → Kaldır.</li>
        </ul>
        <p>Platformda erişimi kaldırdığınızda NaHaber bu hesapla artık yayın yapamaz; panel hesabı «yeniden bağlantı gerekli» olarak gösterir.</p>

        <h2>Platform üzerinden gelen silme talepleri</h2>
        <p>
          Facebook, Instagram veya Threads ayarlarından NaHaber erişimini kaldırdığınızda ya da veri silme talebi
          gönderdiğinizde platform bu talebi NaHaber’e otomatik iletir. Talep imzası doğrulanır; o platform
          kimliğiyle bağlanmış hesap bağlantısı kapatılır ve şifreli erişim anahtarı silinir. Size verilen onay
          koduyla bu sayfada talebin durumunu görebilirsiniz. Kalan kayıtların silinmesi veya anonimleştirilmesi
          elle incelenerek yapılır; tamamlanmadan «tamamlandı» olarak gösterilmez.
        </p>

        <h2>Tüm verilerin silinmesini talep etme</h2>
        <p>
          Paylaşım kayıtları dahil hesabınızla ilgili verilerin silinmesini istiyorsanız{' '}
          <a href="mailto:bilgi@nahaber.com" className="text-[rgb(var(--color-brand))] underline">bilgi@nahaber.com</a> adresine,
          bağlı hesabın platformunu ve kullanıcı adını belirterek yazın. 6698 sayılı KVKK kapsamındaki haklarınız
          saklıdır.
        </p>
      </div>
    </NewspaperEditorialPage>
  )
}
