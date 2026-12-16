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
          Bu bilgiler yalnız seçtiğiniz haberleri ya da hazırladığınız içerikleri, sizin onayınızla ya da sizin açtığınız otomatik paylaşım
          kurallarına göre bu hesapta yayımlamak ve bağlantının sağlığını kontrol etmek için kullanılır. Yapılan
          her paylaşım için içerik, hesap, biçim, sonuç ve platformun verdiği gönderi kimliği kaydedilir; bu kayıt
          aynı içeriğin ikinci kez gönderilmesini önler.
        </p>

        <h2>Bağlantıyı NaHaber’den kaldırma</h2>
        <ol>
          <li>NaHaber’de oturum açın.</li>
          <li>
            Kişisel ve yayıncı hesapları için <a href="/settings/social" className="text-[rgb(var(--color-brand))] underline">Ayarlar → Sosyal hesaplarım</a>,
            Social Studio çalışma alanındaki hesaplar için <strong>Social Studio → Hesap Merkezi</strong>,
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
          Facebook üzerinden gönderdiğiniz veri silme talebinin imzası doğrulanır; o kimlikle bağlanmış hesapların
          bağlantısı kapatılır ve şifreli erişim anahtarları silinir. Size verilen onay koduyla bu sayfada talebin
          durumunu görebilirsiniz. Instagram ve Threads tarafından iletilen talepler kaydedilir ve elle incelenir.
          Yalnız uygulama erişimini kaldırmak veri silme talebi sayılmaz; verilerinizin silinmesi için aşağıdaki adrese
          yazın. Kalan kayıtların silinmesi veya anonimleştirilmesi elle incelenerek yapılır; tamamlanmadan «tamamlandı»
          olarak gösterilmez.
        </p>

        <h2>NaHaber hesabınızı kapatma</h2>
        <p>
          Hesabınızı <a href="/settings/account/delete" className="text-[rgb(var(--color-brand))] underline">Ayarlar → Hesabı sil</a>{' '}
          sayfasından kapatabilirsiniz. Kullanıcı profiliniz ve giriş bilginiz silinir. Hesabı kapatmak bağlı sosyal
          hesapların bağlantısını kendiliğinden kaldırmaz: önce yukarıdaki adımlarla bağlantıları kaldırın. Hesabınızı
          kapattıysanız bağlantıların kaldırılması için bize yazın.
        </p>

        <h2>Tüm verilerin silinmesini talep etme</h2>
        <p>
          Paylaşım kayıtları dahil hesabınızla ilgili verilerin silinmesini istiyorsanız{' '}
          <a href="mailto:bilgi@nahaber.com" className="text-[rgb(var(--color-brand))] underline">bilgi@nahaber.com</a> adresine,
          bağlı hesabın platformunu ve kullanıcı adını belirterek yazın. 6698 sayılı KVKK kapsamındaki haklarınız
          saklıdır.
        </p>

        <h2 id="english" lang="en">Disconnecting accounts and deleting data (English)</h2>
        <div lang="en" className="space-y-4">
          <p>
            <strong>Disconnect in NaHaber.</strong> Sign in, open Social Studio → Hesap Merkezi (Account Center), open the
            account and choose «Bağlantıyı kaldır» (Disconnect). The encrypted access token is deleted; the name, username,
            permission list and expiry are cleared; automatic publishing rules are turned off and queued posts are
            cancelled. Records of posts already published and audit records are kept to prevent duplicates and to meet
            legal obligations.
          </p>
          <p>
            <strong>Data deletion requests sent through Facebook.</strong> We verify the signature, close the connections
            made with that Facebook identity and delete their access tokens. You receive a confirmation code and can see the
            status on this page. Requests received from Instagram and Threads are recorded and reviewed manually. Removing
            the app on the platform is not by itself a data deletion request.
          </p>
          <p>
            <strong>Closing your NaHaber account.</strong> Your user profile and sign-in are deleted. This does not disconnect
            social accounts automatically, so please disconnect them first.
          </p>
          <p>
            <strong>Delete everything else.</strong> Write to{' '}
            <a href="mailto:bilgi@nahaber.com" className="text-[rgb(var(--color-brand))] underline">bilgi@nahaber.com</a> with
            the platform and username. Remaining records are reviewed manually and are not shown as completed until they are.
          </p>
        </div>
      </div>
    </NewspaperEditorialPage>
  )
}
