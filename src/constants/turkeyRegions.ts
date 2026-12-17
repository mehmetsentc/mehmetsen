/** Türkiye'nin 7 coğrafi bölgesi (il slug'ları constants/cities.ts ile aynı). Social Studio «Bölge» süzgeci. */
export const TURKEY_REGIONS = [
  { id: 'marmara', name: 'Marmara', slugs: ['balikesir', 'bilecik', 'bursa', 'canakkale', 'edirne', 'istanbul', 'kirklareli', 'kocaeli', 'sakarya', 'tekirdag', 'yalova'] },
  { id: 'ege', name: 'Ege', slugs: ['afyonkarahisar', 'aydin', 'denizli', 'izmir', 'kutahya', 'manisa', 'mugla', 'usak'] },
  { id: 'akdeniz', name: 'Akdeniz', slugs: ['adana', 'antalya', 'burdur', 'hatay', 'isparta', 'kahramanmaras', 'mersin', 'osmaniye'] },
  { id: 'ic-anadolu', name: 'İç Anadolu', slugs: ['aksaray', 'ankara', 'cankiri', 'eskisehir', 'karaman', 'kayseri', 'kirikkale', 'kirsehir', 'konya', 'nevsehir', 'nigde', 'sivas', 'yozgat'] },
  { id: 'karadeniz', name: 'Karadeniz', slugs: ['amasya', 'artvin', 'bartin', 'bayburt', 'bolu', 'corum', 'duzce', 'giresun', 'gumushane', 'karabuk', 'kastamonu', 'ordu', 'rize', 'samsun', 'sinop', 'tokat', 'trabzon', 'zonguldak'] },
  { id: 'dogu-anadolu', name: 'Doğu Anadolu', slugs: ['agri', 'ardahan', 'bingol', 'bitlis', 'elazig', 'erzincan', 'erzurum', 'hakkari', 'igdir', 'kars', 'malatya', 'mus', 'tunceli', 'van'] },
  { id: 'guneydogu', name: 'Güneydoğu Anadolu', slugs: ['adiyaman', 'batman', 'diyarbakir', 'gaziantep', 'kilis', 'mardin', 'sanliurfa', 'siirt', 'sirnak'] },
] as const

const BY_SLUG = new Map<string, string>(TURKEY_REGIONS.flatMap((r) => r.slugs.map((s) => [s, r.id] as const)))
export const regionOf = (citySlug: string | null | undefined): string | null => (citySlug ? BY_SLUG.get(citySlug) ?? null : null)
