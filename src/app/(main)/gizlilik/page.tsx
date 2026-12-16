import type { Metadata } from 'next'
import { NewspaperEditorialPage } from '@/components/home/desktop/NewspaperEditorialPage'
import { getSiteUrl } from '@/lib/seo'

const siteName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || 'NaHaber'
const siteUrl = getSiteUrl()

export const metadata: Metadata = {
  title: 'Gizlilik Politikası',
  description: `${siteName} gizlilik politikası. Kişisel verilerinizin nasıl toplandığı, işlendiği ve korunduğu hakkında bilgi edinin.`,
  alternates: { canonical: `${siteUrl}/gizlilik` },
  robots: { index: true, follow: true },
}

export default function GizlilikPage() {
  return (
    <NewspaperEditorialPage
      title="Gizlilik Politikası"
      kicker="Yasal"
      updated="Son güncelleme: Aralık 2026"
    >
      <div className="space-y-6">
        <h2>1. Toplanan Veriler</h2>
        <p>
          Analitik izni vermeniz halinde sayfa görüntülemeleri, oturum ve anonim ziyaretçi
          kimlikleri, yönlendiren site ve kampanya bilgileri, yaklaşık ülke/şehir, tarayıcı
          dili, saat dilimi, cihaz, işletim sistemi, tarayıcı, sayfada kalma ve kaydırma
          oranı işlenebilir. Ham IP adresi saklanmaz; güvenlik ve tekilleştirme amacıyla
          maskelenmiş ve geri döndürülemez özetlenmiş biçimi kullanılır. Üyelik
          oluşturmanız durumunda e-posta adresiniz ve kullanıcı adınız da işlenmektedir.
        </p>

        <h2>2. Verilerin Kullanımı</h2>
        <p>
          Toplanan veriler yalnızca hizmetin iyileştirilmesi, kişiselleştirilmiş içerik
          sunulması ve teknik sorunların çözümü amacıyla kullanılmaktadır. Verileriniz
          herhangi bir üçüncü tarafa satılmamaktadır.
        </p>

        <h2>3. Çerezler</h2>
        <p>
          Zorunlu depolama oturum yönetimi için kullanılır. Analitik amaçlı ziyaretçi ve
          oturum tanımlayıcıları yalnızca açık analitik izninizden sonra oluşturulur.
          Tercihinizi çerez ayarlarından dilediğiniz zaman değiştirebilirsiniz. Ayrıntılı
          analitik olayları en fazla 90 gün tutulur ve günlük otomatik temizleme ile silinir.
        </p>

        <h2>4. Reklam ve Üçüncü Taraf Teknolojileri</h2>
        <p>
          {siteName}, reklamları sunmak amacıyla <strong>Google AdSense</strong> hizmetini
          kullanmaktadır. Google, <strong>DoubleClick DART çerezi</strong> dahil olmak üzere
          çeşitli çerezler aracılığıyla sitenize ve internet genelindeki önceki ziyaretlerinize
          dayalı reklamlar gösterebilir.
        </p>
        <p>
          Üçüncü taraf reklam sunucuları veya reklam ağları, {siteName}&apos;de yayınlanan reklamlarda
          ve bağlantılarda doğrudan tarayıcınıza gönderilen çerezler, JavaScript veya web işaretçileri
          (web beacon) kullanabilir. Bu durumda IP adresiniz otomatik olarak ilgili servise iletilir.
          Bu teknolojiler ilgili reklam kampanyalarının etkinliğini ölçmek ve/veya ziyaret ettiğiniz
          web sitelerinde gördüğünüz reklam içeriklerini kişiselleştirmek amacıyla kullanılmaktadır.
        </p>
        <p>
          {siteName}&apos;nin, üçüncü taraf reklam sunucularının kullandığı bu çerezler üzerinde herhangi
          bir erişimi veya denetimi bulunmamaktadır.
        </p>
        <p>
          Kişiselleştirilmiş reklamları devre dışı bırakmak için aşağıdaki bağlantıları kullanabilirsiniz:
        </p>
        <ul>
          <li>
            <a href="https://www.google.com/settings/ads" target="_blank" rel="noopener noreferrer"
              className="text-[rgb(var(--color-brand))] underline">
              Google Reklam Ayarları
            </a>
          </li>
          <li>
            <a href="https://optout.networkadvertising.org/" target="_blank" rel="noopener noreferrer"
              className="text-[rgb(var(--color-brand))] underline">
              Network Advertising Initiative (NAI) çıkış sayfası
            </a>
          </li>
          <li>
            <a href="https://optout.aboutads.info/" target="_blank" rel="noopener noreferrer"
              className="text-[rgb(var(--color-brand))] underline">
              Digital Advertising Alliance (DAA) çıkış sayfası
            </a>
          </li>
        </ul>
        <p>
          Google&apos;ın gizlilik politikası hakkında daha fazla bilgi için{' '}
          <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer"
            className="text-[rgb(var(--color-brand))] underline">
            Google Gizlilik Politikası
          </a>&apos;nı inceleyebilirsiniz.
        </p>

        <h2>5. Bağlanan Sosyal Medya Hesapları (Instagram, Facebook, Threads)</h2>
        <p>
          Bir Instagram profesyonel hesabını, Facebook Sayfasını veya Threads hesabını {siteName}&apos;e
          bağladığınızda giriş ve izin onayı platformun (Meta) kendi ekranında yapılır; şifreniz
          {' '}{siteName} tarafından görülmez ve saklanmaz. Hesap/sayfa kimliği, görünen ad, kullanıcı adı,
          verdiğiniz izinlerin listesi, erişim anahtarının geçerlilik süresi ve şifrelenmiş erişim anahtarı
          saklanır. Bu bilgiler yalnız seçtiğiniz haberleri ya da hazırladığınız metin, bağlantı ve görselleri
          sizin onayınızla veya sizin açtığınız otomatik paylaşım kurallarına göre bu hesapta yayımlamak,
          gönderiyi talebinizle düzenlemek veya silmek, sonucun platformda göründüğünü doğrulamak ve bağlantı
          sağlığını kontrol etmek için kullanılır. İçerik, yayımlanması için seçtiğiniz platforma gönderilir;
          bağlantı bilgileri satılmaz ve reklam amacıyla kullanılmaz. Her paylaşım için içerik, hesap, sonuç ve
          platform gönderi kimliği kaydedilir.
        </p>
        <p>
          <strong>Social Studio çalışma alanları.</strong> Social Studio&apos;da hazırladığınız içerik, yüklediğiniz
          medya ve bağladığınız hesaplar yalnız çalışma alanınızın üyelerine görünür. Destek veya güvenlik için
          yetkili {siteName} yöneticileri de erişebilir.
        </p>
        <p>
          <strong>Yapay zekâ.</strong> {siteName} haber üretiminde yapay zekâ hizmetleri kullanır. Müşteri çalışma
          alanlarında mesaj ve yorumların yapay zekâ hizmetlerine gönderilmesi varsayılan olarak kapalıdır.
          {' '}{siteName}&apos;in kendi hesaplarında bir editör yanıt taslağı isterse mesaj veya yorum metni, e-posta ve
          telefon gibi bilgiler maskelendikten sonra yapay zekâ hizmetine gönderilir.
        </p>
        <p>
          Bağlantıyı kaldırma ve verilerin silinmesi için{' '}
          <a href="/sosyal-hesap-veri-silme" className="text-[rgb(var(--color-brand))] underline">
            Sosyal hesap bağlantısı ve veri silme
          </a>{' '}
          sayfasına bakın. Meta&apos;nın veri işleme koşulları için{' '}
          <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener noreferrer"
            className="text-[rgb(var(--color-brand))] underline">Meta Gizlilik Politikası</a>
          {' '}geçerlidir.
        </p>
        <p>
          <strong>Sosyal medya etkileşimleri ve yorumlar.</strong> {siteName} hesaplarından paylaşılan
          gönderilerin görüntülenme, beğeni, yorum ve paylaşım sayıları ile bu gönderilere yazılan
          yorumlar, platformların resmî arayüzleriyle paylaşımdan sonraki 7 gün boyunca okunur ve ilgili
          haberin veya videonun altında «Sosyal medyada» bölümünde gösterilebilir. Yorumlar yalnız editör
          onayından sonra, yazıldığı platform ve platformdaki kullanıcı adıyla gösterilir; profil fotoğrafı
          ve başka kişisel bilgi alınmaz. Platformda silinen yorum {siteName}&apos;den de kaldırılır.
          Yorumunuzun kaldırılmasını{' '}
          <a href="mailto:bilgi@nahaber.com" className="text-[rgb(var(--color-brand))] underline">
            bilgi@nahaber.com
          </a>{' '}
          adresinden isteyebilirsiniz.
        </p>
        <p>
          <strong>TikTok bağlantısı.</strong> Bir {siteName} editörü TikTok hesabını bağladığında, TikTok&apos;un
          kendi giriş ekranında izin verilir; şifre {siteName}&apos;e gelmez. {siteName} yalnız TikTok&apos;un verdiği
          hesap kimliğini (open_id), görünen adı ve profil fotoğrafı bağlantısını alır; erişim anahtarı şifrelenmiş
          olarak sunucuda saklanır ve tarayıcıya gönderilmez. Bu bağlantı yalnız editörün her paylaşımda seçtiği ayarlarla
          (görünürlük, yorum / Duet / Stitch izinleri, ticari içerik bildirimi) haber videosu göndermek için kullanılır.
          Bağlantı {siteName} panelinden ya da TikTok uygulamasında Ayarlar → Güvenlik → Uygulama izinleri bölümünden
          kaldırılabilir. TikTok&apos;un veri işleme koşulları için{' '}
          <a href="https://www.tiktok.com/legal/page/row/privacy-policy/tr" target="_blank" rel="noopener noreferrer"
            className="text-[rgb(var(--color-brand))] underline">TikTok Gizlilik Politikası</a>
          {' '}geçerlidir.
        </p>
        <p>
          <strong>YouTube bağlantısı.</strong> Bir {siteName} editörü YouTube kanalını Google&apos;ın kendi giriş ekranında
          bağlar; şifre {siteName}&apos;e gelmez. Kanal kimliği, kanal adı, verilen izinler ve şifrelenmiş erişim anahtarı
          saklanır; haber videosu yüklemek ve sonucunu izlemek için kullanılır. Erişim {siteName} panelinden veya Google
          hesabınızdaki üçüncü taraf erişimi ayarlarından kaldırılabilir.
        </p>

        <h2>6. KVKK Hakları</h2>
        <p>
          6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında verilerinize erişim,
          düzeltme ve silme haklarına sahipsiniz. Talepleriniz için{' '}
          <a href="mailto:bilgi@nahaber.com" className="text-[rgb(var(--color-brand))] underline">
            bilgi@nahaber.com
          </a>{' '}
          adresine yazabilirsiniz.
        </p>

        <h2>7. Üçüncü Taraf Gizlilik Politikaları</h2>
        <p>
          {siteName}&apos;nin gizlilik politikası yalnızca bu siteye uygulanmaktadır.
          Üçüncü taraf reklam ortakları, analiz sağlayıcıları veya bağlantılı siteler için
          ayrı gizlilik politikaları geçerlidir. Bu üçüncü tarafların uygulamalarından
          {siteName} sorumlu tutulamaz. Başlıca üçüncü taraf hizmetlerimiz:
        </p>
        <ul>
          <li>
            <strong>Google AdSense / Google LLC</strong> —{' '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer"
              className="text-[rgb(var(--color-brand))] underline">gizlilik politikası</a>
          </li>
          <li>
            <strong>Google Analytics / Google LLC</strong> —{' '}
            <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer"
              className="text-[rgb(var(--color-brand))] underline">gizlilik politikası</a>
          </li>
          <li>
            <strong>Firebase / Google LLC</strong> — kimlik doğrulama ve veritabanı
          </li>
          <li>
            <strong>Hetzner Online GmbH</strong> — uygulama sunucusu
          </li>
          <li>
            <strong>Railway Corporation</strong> — video işleme ve haber toplama sunucuları
          </li>
          <li>
            <strong>Cloudflare, Inc.</strong> — ağ güvenliği ve içerik dağıtımı
          </li>
          <li>
            <strong>OneSignal, Inc.</strong> — izin verirseniz tarayıcı bildirimleri
          </li>
          <li>
            <strong>Meta Platforms (Instagram, Facebook, Threads)</strong> — yalnız hesabınızı bağlarsanız, seçtiğiniz içeriğin yayımlanması —{' '}
            <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener noreferrer"
              className="text-[rgb(var(--color-brand))] underline">gizlilik politikası</a>
          </li>
        </ul>

        <h2>8. İletişim</h2>
        <p>
          Gizlilik politikamızla ilgili sorularınız için{' '}
          <a href="/iletisim" className="text-[rgb(var(--color-brand))] underline">
            iletişim sayfamızı
          </a>{' '}
          ziyaret edebilirsiniz.
        </p>

        <h2 id="english" lang="en">Privacy of connected social accounts (English)</h2>
        <div lang="en" className="space-y-4">
          <p>
            <strong>Connecting accounts.</strong> You connect a Facebook Page, Instagram professional account or Threads
            profile on the platform&apos;s own official login screen. {siteName} never sees or stores your password. We store
            the account or Page ID, display name, username, the permissions you granted, token expiry and the encrypted
            access token. The token is used only on our servers.
          </p>
          <p>
            <strong>Purpose.</strong> We use this data only to show the connected account, to publish, edit or delete the
            content you prepare on your instruction, to confirm that a post is live and to check the health of the
            connection. Content is sent to the platform you select. We do not sell connection data or use it for advertising.
          </p>
          <p>
            <strong>Workspaces.</strong> Your content, media and connected accounts are visible only to members of your
            workspace, and to authorised {siteName} administrators for support or security.
          </p>
          <p>
            <strong>Artificial intelligence.</strong> In customer workspaces, sending messages or comments to AI services is
            off by default.
          </p>
          <p>
            <strong>Service providers.</strong> Google Firebase (sign-in, database and files), Hetzner (application server), Railway (video processing and news collection servers),
            Cloudflare (network security and delivery) and the platforms you connect.
          </p>
          <p>
            <strong>Retention and deletion.</strong> The access token is kept while the account is connected and is deleted
            when you disconnect it. Records of published posts are kept to prevent duplicates and for audit. See{' '}
            <a href="/sosyal-hesap-veri-silme#english" className="text-[rgb(var(--color-brand))] underline">data deletion</a>{' '}
            or write to{' '}
            <a href="mailto:bilgi@nahaber.com" className="text-[rgb(var(--color-brand))] underline">bilgi@nahaber.com</a>.
          </p>
        </div>
      </div>
    </NewspaperEditorialPage>
  )
}
